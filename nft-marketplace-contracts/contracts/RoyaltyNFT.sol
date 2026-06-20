// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {ERC721} from "@openzeppelin/contracts/token/ERC721/ERC721.sol";
import {ERC721URIStorage} from "@openzeppelin/contracts/token/ERC721/extensions/ERC721URIStorage.sol";
import {ERC2981} from "@openzeppelin/contracts/token/common/ERC2981.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";

/// @title RoyaltyNFT
/// @notice ERC-721 NFT with EIP-2981 on-chain royalties. Unlike the standard
///         EIP-2981 reference implementation (which sends 100% of the
///         royalty to a single recipient), this contract supports splitting
///         a token's royalty between multiple collaborators at mint time.
///         royaltyInfo() still returns a single (receiver, amount) pair as
///         required by the EIP-2981 interface -- that receiver is this
///         contract itself, which then fans the payment out to each
///         collaborator according to their stored split when
///         distributeRoyalty() is called (the marketplace contract does
///         this automatically on every sale).
contract RoyaltyNFT is ERC721URIStorage, ERC2981, Ownable {
    /// @notice One collaborator's share of a token's royalty.
    /// @dev basisPoints are out of the token's total royalty, NOT out of
    ///      the sale price. e.g. if a token has a 10% total royalty and a
    ///      collaborator has basisPoints = 5000 (50%), they get 5% of the
    ///      sale price.
    struct RoyaltySplit {
        address recipient;
        uint96 basisPoints; // out of 10_000, must sum to 10_000 across all splits for a token
    }

    uint256 private _nextTokenId;

    /// @dev tokenId => list of royalty splits for that token
    mapping(uint256 => RoyaltySplit[]) private _royaltySplits;

    /// @dev tracks pending (unclaimed) royalty balances, in wei, per address.
    ///      We use a pull-payment pattern here (rather than pushing ETH
    ///      directly in distributeRoyalty) so that a misbehaving or
    ///      non-payable collaborator address can never block a sale or
    ///      royalty distribution for everyone else.
    mapping(address => uint256) public pendingWithdrawals;

    event Minted(
        uint256 indexed tokenId,
        address indexed creator,
        string tokenURI,
        uint96 totalRoyaltyBasisPoints
    );
    event RoyaltyDistributed(
        uint256 indexed tokenId,
        uint256 totalAmount,
        address[] recipients,
        uint256[] amounts
    );
    event Withdrawn(address indexed recipient, uint256 amount);

    error InvalidSplitsTotal(uint96 providedTotal);
    error EmptySplits();
    error RoyaltyTooHigh(uint96 basisPoints);
    error NothingToWithdraw();
    error WithdrawFailed();
    error NotTokenOwnerOrApproved();

    uint96 public constant MAX_ROYALTY_BASIS_POINTS = 2500; // 25% hard cap

    constructor() ERC721("RoyaltyNFT", "RNFT") Ownable(msg.sender) {}

    /// @notice Mint a new NFT with one or more royalty recipients.
    /// @param to The address that will own the newly minted token.
    /// @param uri The token's metadata URI (e.g. ipfs://...).
    /// @param totalRoyaltyBasisPoints Total royalty for this token, out of
    ///        10_000 (e.g. 800 = 8%). Capped at MAX_ROYALTY_BASIS_POINTS.
    /// @param splits How that total royalty is divided between
    ///        collaborators. Each split's basisPoints is relative to the
    ///        total (i.e. all splits' basisPoints must sum to exactly
    ///        10_000), NOT relative to the sale price directly.
    function mint(
        address to,
        string memory uri,
        uint96 totalRoyaltyBasisPoints,
        RoyaltySplit[] memory splits
    ) external returns (uint256) {
        if (totalRoyaltyBasisPoints > MAX_ROYALTY_BASIS_POINTS) {
            revert RoyaltyTooHigh(totalRoyaltyBasisPoints);
        }
        if (splits.length == 0) revert EmptySplits();

        uint96 splitTotal = 0;
        for (uint256 i = 0; i < splits.length; i++) {
            splitTotal += splits[i].basisPoints;
        }
        if (splitTotal != 10_000) revert InvalidSplitsTotal(splitTotal);

        uint256 tokenId = _nextTokenId++;
        _safeMint(to, tokenId);
        _setTokenURI(tokenId, uri);

        // royaltyInfo() will report this contract as the receiver; the
        // marketplace forwards the royalty here, and distributeRoyalty()
        // (called automatically by the marketplace, or manually by anyone)
        // fans it out per the stored splits.
        _setTokenRoyalty(tokenId, address(this), totalRoyaltyBasisPoints);

        for (uint256 i = 0; i < splits.length; i++) {
            _royaltySplits[tokenId].push(splits[i]);
        }

        emit Minted(tokenId, to, uri, totalRoyaltyBasisPoints);
        return tokenId;
    }

    /// @notice Returns the royalty splits configured for a token.
    function royaltySplitsOf(
        uint256 tokenId
    ) external view returns (RoyaltySplit[] memory) {
        return _royaltySplits[tokenId];
    }

    /// @notice Distributes a royalty payment for a token to its
    ///         collaborators, crediting each their share to
    ///         pendingWithdrawals. Called by the marketplace contract
    ///         immediately after it forwards a royalty payment here, but
    ///         can also be triggered by anyone if ETH ends up sitting in
    ///         this contract for a given token (e.g. a direct transfer).
    /// @dev This function assumes msg.value is the total royalty owed for
    ///      this token from one sale.
    function distributeRoyalty(uint256 tokenId) external payable {
        RoyaltySplit[] memory splits = _royaltySplits[tokenId];
        uint256 total = msg.value;

        address[] memory recipients = new address[](splits.length);
        uint256[] memory amounts = new uint256[](splits.length);

        uint256 distributed = 0;
        for (uint256 i = 0; i < splits.length; i++) {
            uint256 share;
            if (i == splits.length - 1) {
                // last recipient gets the remainder to avoid rounding dust
                share = total - distributed;
            } else {
                share = (total * splits[i].basisPoints) / 10_000;
                distributed += share;
            }
            pendingWithdrawals[splits[i].recipient] += share;
            recipients[i] = splits[i].recipient;
            amounts[i] = share;
        }

        emit RoyaltyDistributed(tokenId, total, recipients, amounts);
    }

    /// @notice Withdraw your accumulated royalty earnings.
    /// @dev Pull-payment pattern: protects against a single bad recipient
    ///      (e.g. a contract that reverts on receive) blocking payouts to
    ///      everyone else, and against reentrancy (balance is zeroed before
    ///      the external call).
    function withdraw() external {
        uint256 amount = pendingWithdrawals[msg.sender];
        if (amount == 0) revert NothingToWithdraw();

        pendingWithdrawals[msg.sender] = 0;

        (bool success, ) = payable(msg.sender).call{value: amount}("");
        if (!success) revert WithdrawFailed();

        emit Withdrawn(msg.sender, amount);
    }

    /// @notice Burn a token. Only the owner or an approved operator may
    ///         call this.
    function burn(uint256 tokenId) external {
        if (
            ownerOf(tokenId) != msg.sender &&
            !isApprovedForAll(ownerOf(tokenId), msg.sender) &&
            getApproved(tokenId) != msg.sender
        ) {
            revert NotTokenOwnerOrApproved();
        }
        _burn(tokenId);
    }

    // --- Required overrides for multiple inheritance ---

    function tokenURI(
        uint256 tokenId
    ) public view override(ERC721URIStorage) returns (string memory) {
        return super.tokenURI(tokenId);
    }

    function supportsInterface(
        bytes4 interfaceId
    ) public view override(ERC721URIStorage, ERC2981) returns (bool) {
        return super.supportsInterface(interfaceId);
    }
}
