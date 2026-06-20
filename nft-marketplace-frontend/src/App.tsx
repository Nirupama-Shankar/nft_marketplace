import { Routes, Route } from "react-router-dom";
import { Navbar } from "./components/Navbar";
import { BrowsePage } from "./pages/BrowsePage";
import { MintPage } from "./pages/MintPage";
import { CreatorDashboardPage } from "./pages/CreatorDashboardPage";
import { NftDetailPage } from "./pages/NftDetailPage";

export default function App() {
  return (
    <div className="min-h-screen bg-zinc-50">
      <Navbar />
      <Routes>
        <Route path="/" element={<BrowsePage />} />
        <Route path="/mint" element={<MintPage />} />
        <Route path="/creator" element={<CreatorDashboardPage />} />
        <Route path="/nft/:id" element={<NftDetailPage />} />
      </Routes>
    </div>
  );
}
