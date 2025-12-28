import { useState, useEffect } from "react";
import axios from "axios";
import "./admin.css";

const API = "http://192.168.29.97:5000";

function AdminPage() {
  const [collapsed, setCollapsed] = useState(true);
  const [section, setSection] = useState("dashboard");
  const [pin, setPin] = useState("");
  const [loggedIn, setLoggedIn] = useState(false);

  const [today, setToday] = useState({});
  const [month, setMonth] = useState({});
  const [insideVehicles, setInsideVehicles] = useState([]);

  const [profile, setProfile] = useState({
    parking_board_name: "",
    parking_stand_name: "",
    parking_address: "",
  });

  // admin security
  const [oldPin, setOldPin] = useState("");
  const [newPin, setNewPin] = useState("");

  // report calendar
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  const headers = { "x-admin-pin": pin };

  /* ================= LOGIN ================= */
  const login = async () => {
    try {
      const r = await axios.post(`${API}/admin/login`, { pin });
      if (r.data.success) {
        setLoggedIn(true);
      } else {
        alert("Invalid PIN");
      }
    } catch {
      alert("Login failed");
    }
  };

  /* ================= LOGOUT ================= */
  const logout = () => {
    setPin("");
    setLoggedIn(false);
    setSection("dashboard");
  };

  /* ================= LOAD DATA ================= */
  const loadDashboard = async () => {
    const t = await axios.get(`${API}/admin/today-collection`, { headers });
    const m = await axios.get(`${API}/admin/monthly-collection`, { headers });
    setToday(t.data);
    setMonth(m.data);
  };

  const loadProfile = async () => {
    const p = await axios.get(`${API}/admin/profile`, { headers });
    setProfile(p.data);
  };

  const loadVehiclesInside = async () => {
    const r = await axios.get(`${API}/admin/vehicles-inside`, { headers });
    setInsideVehicles(r.data.vehicles);
  };

  /* ================= SAVE PROFILE ================= */
  const saveProfile = async () => {
    await axios.put(`${API}/admin/profile`, profile, { headers });
    alert("Profile updated");
  };

  /* ================= CHANGE PIN ================= */
  const changePin = async () => {
    if (!oldPin || !newPin) {
      alert("Enter old & new PIN");
      return;
    }

    try {
      await axios.post(
        `${API}/admin/change-pin`,
        { oldPin, newPin },
        { headers }
      );
      alert("Admin PIN changed");
      setOldPin("");
      setNewPin("");
    } catch (err) {
      alert(err.response?.data?.message || "Failed to change PIN");
    }
  };

  /* ================= DOWNLOAD PDF ================= */
  const downloadPDF = async (url, name) => {
    const res = await axios.get(url, { headers, responseType: "blob" });
    const blob = new Blob([res.data], { type: "application/pdf" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = name;
    link.click();
  };

  /* ================= AFTER LOGIN ================= */
  useEffect(() => {
    if (loggedIn) {
      loadDashboard();
      loadProfile();
    }
  }, [loggedIn]);

  /* ================= LOGIN SCREEN ================= */
  if (!loggedIn) {
    return (
      <div className="login-box">
        <h2>Parking Stand Admin</h2>
        <input
          type="password"
          placeholder="Enter Admin PIN"
          value={pin}
          onChange={(e) => setPin(e.target.value)}
        />
        <button onClick={login}>Login</button>
      </div>
    );
  }

  /* ================= MAIN UI ================= */
  return (
    <div className="admin-wrapper">
      {/* SIDEBAR */}
      <aside className={`sidebar ${collapsed ? "" : "expanded"}`}>
        <div className="sidebar-top">
          <span className="burger" onClick={() => setCollapsed(!collapsed)}>
            ☰
          </span>
        </div>

        {!collapsed && (
          <div className="menu">
            <button
              className={section === "dashboard" ? "active" : ""}
              onClick={() => setSection("dashboard")}
            >
              📊 Dashboard
            </button>

            <button
              className={section === "profile" ? "active" : ""}
              onClick={() => setSection("profile")}
            >
              🏢 Parking Profile
            </button>

            <button
              className={section === "reports" ? "active" : ""}
              onClick={() => {
                setSection("reports");
                loadVehiclesInside();
              }}
            >
              📄 Reports
            </button>
          </div>
        )}
      </aside>

      {/* MAIN */}
      <main className="main">
        <h2 className="page-title">Parking Stand Admin</h2>

        {/* DASHBOARD */}
        {section === "dashboard" && (
          <div className="cards">
            <div className="card">
              <h4>Today Total</h4>
              <b>₹ {today.total || 0}</b>
            </div>

            <div className="card">
              <h4>Today Cash</h4>
              <b>₹ {(today.token_cash || 0) + (today.pass_cash || 0)}</b>
            </div>

            <div className="card">
              <h4>Today UPI</h4>
              <b>₹ {(today.token_upi || 0) + (today.pass_upi || 0)}</b>
            </div>

            <div className="card highlight">
              <h4>Monthly Total</h4>
              <b>₹ {month.total || 0}</b>
            </div>

            <div className="card">
              <h4>Monthly Cash</h4>
              <b>₹ {month.cash || 0}</b>
            </div>

            <div className="card">
              <h4>Monthly UPI</h4>
              <b>₹ {month.upi || 0}</b>
            </div>
          </div>
        )}

        {/* PARKING PROFILE + ADMIN SECURITY */}
        {section === "profile" && (
          <div className="card form">
            <h3>Parking Profile</h3>

            <input
              placeholder="Parking Board Nsame"
              value={profile.parking_board_name}
              onChange={(e) =>
                setProfile({ ...profile, parking_board_name: e.target.value })
              }
            />

            <input
              placeholder="Parking Stand Name"
              value={profile.parking_stand_name}
              onChange={(e) =>
                setProfile({ ...profile, parking_stand_name: e.target.value })
              }
            />

            <textarea
              placeholder="Parking Address"
              value={profile.parking_address}
              onChange={(e) =>
                setProfile({ ...profile, parking_address: e.target.value })
              }
            />

            <button onClick={saveProfile}>Save Profile</button>

            <hr />

            <h3>Admin Security</h3>

            <input
              type="password"
              placeholder="Old Admin PIN"
              value={oldPin}
              onChange={(e) => setOldPin(e.target.value)}
            />

            <input
              type="password"
              placeholder="New Admin PIN"
              value={newPin}
              onChange={(e) => setNewPin(e.target.value)}
            />

            <button onClick={changePin}>Change PIN</button>

            <button className="logout-btn" onClick={logout}>
              Logout
            </button>
          </div>
        )}

        {/* REPORTS */}
        {section === "reports" && (
          <div className="card">
            <h3>Vehicles Inside</h3>

            <table className="report-table">
              <thead>
                <tr>
                  <th>Vehicle</th>
                  <th>Type</th>
                  <th>Entry Time</th>
                  <th>Paid</th>
                  <th>Amount</th>
                  <th>Mode</th>
                </tr>
              </thead>
              <tbody>
                {insideVehicles.map((v, i) => (
                  <tr key={i}>
                    <td>{v.vehicle_number}</td>
                    <td>{v.vehicle_type}</td>
                    <td>{new Date(v.entry_time).toLocaleString()}</td>
                    <td>{v.entry_paid_amount > 0 ? "YES" : "NO"}</td>
                    <td>₹ {v.entry_paid_amount || 0}</td>
                    <td>{v.entry_payment_mode || "-"}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <h3 style={{ marginTop: 25 }}>Download Report</h3>

            <div className="report-filters">
              <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
              <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} />
              <button
                onClick={() =>
                  downloadPDF(
                    `${API}/admin/report/custom/pdf?from=${fromDate}&to=${toDate}`,
                    "Custom_Report.pdf"
                  )
                }
              >
                Download PDF
              </button>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

export default AdminPage;
