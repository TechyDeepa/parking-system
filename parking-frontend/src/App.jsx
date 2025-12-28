import { useState } from "react";

import EntryPage from "./pages/EntryPage";
import PassPage from "./pages/pass";
import ExitPage from "./pages/ExitPage";
import AdminPage from "./pages/AdminPage";

function App() {
  const [tab, setTab] = useState("entry");

  return (
    <div className="container">
      <h1>🚗 Parking Stand System</h1>

      <div style={{ display: "flex", gap: "10px", marginBottom: "20px" }}>
        <button onClick={() => setTab("entry")}>Entry</button>
        <button onClick={() => setTab("exit")}>Exit</button>
        <button onClick={() => setTab("monthly")}>Monthly Pass</button>
        <button onClick={() => setTab("admin")}>Admin</button>
      </div>

      {tab === "entry" && <EntryPage />}
      {tab === "exit" && <ExitPage />}
      {tab === "monthly" && <PassPage />}
      {tab === "admin" && <AdminPage />}
    </div>
  );
}

export default App;
