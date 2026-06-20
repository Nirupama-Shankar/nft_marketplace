// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {IERC721} from "@openzeppelin/contracts/token/ERC721/IERC721.sol";
import {IERC2981} from "@openzeppelin/contracts/interfaces/IERC2981.sol";
import {IERC165} from "@openzeppelin/contracts/utils/introspection/IERC165.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";
import {RoyaltyNFT} from "./RoyaltyNFT.sol";

/// @title Marketplace
/// @notice A simple fixed-price NFT marketplace that enforces EIP-2981
///         royalties on every sale. Unlike marketplaces that treat
///         royalties as optional/off-chain, this contract calculates and
///         forwards the royalty as part of the same transaction as the
///         sale -- a seller cannot complete a sale without the royalty
///         being paid out.
contract Marketplace is ReentrancyGuard, Ownable {
    struct Listing {
        address seller;
        address nftContract;
        uint256 tokenId;
        uint256 price; // in wei
        bool active;
    }

    /// @dev marketplace fee, in basis points out of 10_000. e.g. 250 = 2.5%
    uint96 public marketplaceFeeBasisPoints;
    address public feeRecipient;

    /// @dev listingId => Listing
    mapping(uint256 => Listing) public listings;
    uint256 private _nextListingId;

    /// @dev nftContract => tokenId => listingId, used to prevent double-listing
    mapping(address => mapping(uint256 => uint256)) public activeListingId;
    mapping(address => mapping(uint256 => bool)) public isListed;

    event Listed(
        uint256 indexed listingId,
        address indexed seller,
        address indexed nftContract,
        uint256 tokenId,
        uint256 price
    );
    event ListingCancelled(uint256 indexed listingId);
    event Sold(
        uint256 indexed listingId,
        address indexed buyer,
        address indexed seller,
        uint256 price,
        uint256 royaltyAmount,
        uint256 marketplaceFeeAmount,
        uint256 sellerProceeds
    );
    event MarketplaceFeeUpdated(uint96 newFeeBasisPoints);
    event FeeRecipientUpdated(address newRecipient);

    error NotTokenOwner();
    error MarketplaceNotApproved();
    error PriceMustBeAboveZero();
    error AlreadyListed();
    error ListingNotActive();
    error NotSeller();
    error IncorrectPaymentAmount(uint256 sent, uint256 required);
    error FeeTooHigh(uint96 basisPoints);
    error TransferFailed();

    uint96 public constant MAX_MARKETPLACE_FEE_BASIS_POINTS = 1000; // 10% hard cap

    constructor(
        uint96 _marketplaceFeeBasisPoints,
        address _feeRecipient
    ) Ownable(msg.sender) {
        if (_marketplaceFeeBasisPoints > MAX_MARKETPLACE_FEE_BASIS_POINTS) {
            revert FeeTooHigh(_marketplaceFeeBasisPoints);
        }
        marketplaceFeeBasisPoints = _marketplaceFeeBasisPoints;
        feeRecipient = _feeRecipient;
    }

    /// @notice List an NFT for sale at a fixed price.
    /// @dev Caller must own the token and must have approved this
    ///      marketplace contract (via approve() or setApprovalForAll())
    ///      before listing.
    function listItem(
        address nftContract,
        uint256 tokenId,
        uint256 price
    ) external returns (uint256 listingId) {
        if (price == 0) revert PriceMustBeAboveZero();
        if (isListed[nftContract][tokenId]) revert AlreadyListed();

        IERC721 nft = IERC721(nftContract);
        if (nft.ownerOf(tokenId) != msg.sender) revert NotTokenOwner();
        if (
            nft.getApproved(tokenId) != address(this) &&
            !nft.isApprovedForAll(msg.sender, address(this))
        ) {
            revert MarketplaceNotApproved();
        }

        listingId = _nextListingId++;
        listings[listingId] = Listing({
            seller: msg.sender,
            nftContract: nftContract,
            tokenId: tokenId,
            price: price,
            active: true
        });
        isListed[nftContract][tokenId] = true;
        activeListingId[nftContract][tokenId] = listingId;

        emit Listed(listingId, msg.sender, nftContract, tokenId, price);
    }

    /// @notice Cancel an active listing. Only callable by the seller.
    function cancelListing(uint256 listingId) external {
        Listing storage listing = listings[listingId];
        if (!listing.active) revert ListingNotActive();
        if (listing.seller != msg.sender) revert NotSeller();

        listing.active = false;
        isListed[listing.nftContract][listing.tokenId] = false;

        emit ListingCancelled(listingId);
    }

    /// @notice Buy a listed NFT. Sends the exact listing price as msg.value.
    /// @dev Splits the payment three ways in a single transaction:
    ///        1. royalty (per EIP-2981 royaltyInfo) -> the NFT contract,
    ///           which then fans it out to collaborators
    ///        2. marketplace fee -> feeRecipient
    ///        3. remainder -> seller
    ///      nonReentrant guards against malicious NFT contracts or fee
    ///      recipients re-entering during the external calls below.
    function buyItem(uint256 listingId) external payable nonReentrant {
        Listing storage listing = listings[listingId];
        if (!listing.active) revert ListingNotActive();
        if (msg.value != listing.price) {
            revert IncorrectPaymentAmount(msg.value, listing.price);
        }

        // Effects before interactions: deactivate the listing first.
        listing.active = false;
        isListed[listing.nftContract][listing.tokenId] = false;

        address seller = listing.seller;
        address nftContract = listing.nftContract;
        uint256 tokenId = listing.tokenId;
        uint256 price = listing.price;

        uint256 royaltyAmount = 0;
        address royaltyReceiver = address(0);

        if (IERC165(nftContract).supportsInterface(type(IERC2981).interfaceId)) {
            (royaltyReceiver, royaltyAmount) = IERC2981(nftContract).royaltyInfo(
                tokenId,
                price
            );
        }

        uint256 marketplaceFeeAmount = (price * marketplaceFeeBasisPoints) /
            10_000;
        uint256 sellerProceeds = price - royaltyAmount - marketplaceFeeAmount;

        // Transfer the NFT to the buyer first.
        IERC721(nftContract).safeTransferFrom(seller, msg.sender, tokenId);

        // Pay the royalty. If the NFT is our RoyaltyNFT contract, call
        // distributeRoyalty() directly so it fans out to collaborators in
        // the same transaction. For any other EIP-2981-compliant contract,
        // just forward the ETH to whatever receiver it reports.
        if (royaltyAmount > 0 && royaltyReceiver != address(0)) {
            if (royaltyReceiver == nftContract) {
                RoyaltyNFT(nftContract).distributeRoyalty{value: royaltyAmount}(
                    tokenId
                );
            } else {
                (bool royaltySuccess, ) = payable(royaltyReceiver).call{
                    value: royaltyAmount
                }("");
                if (!royaltySuccess) revert TransferFailed();
            }
        }

        if (marketplaceFeeAmount > 0) {
            (bool feeSuccess, ) = payable(feeRecipient).call{
                value: marketplaceFeeAmount
            }("");
            if (!feeSuccess) revert TransferFailed();
        }

        (bool sellerSuccess, ) = payable(seller).call{value: sellerProceeds}(
            ""
        );
        if (!sellerSuccess) revert TransferFailed();

        emit Sold(
            listingId,
            msg.sender,
            seller,
            price,
            royaltyAmount,
            marketplaceFeeAmount,
            sellerProceeds
        );
    }

    function setMarketplaceFee(uint96 newFeeBasisPoints) external onlyOwner {
        if (newFeeBasisPoints > MAX_MARKETPLACE_FEE_BASIS_POINTS) {
            revert FeeTooHigh(newFeeBasisPoints);
        }
        marketplaceFeeBasisPoints = newFeeBasisPoints;
        emit MarketplaceFeeUpdated(newFeeBasisPoints);
    }

    function setFeeRecipient(address newRecipient) external onlyOwner {
        feeRecipient = newRecipient;
        emit FeeRecipientUpdated(newRecipient);
    }
}
