import { useState, useEffect, useRef } from "react";
import { Html5QrcodeScanner } from "html5-qrcode";
import { QRCodeCanvas } from "qrcode.react";
import paytmQR from "../assets/paytm-qr.png";
import { createEntry } from "../api/parkingApi";

function EntryPage() {
  /* ================= TAB ================= */
  const [mode, setMode] = useState("token"); // token | pass

  /* ================= DAILY TOKEN ================= */
  const [vehicleNumber, setVehicleNumber] = useState("");
  const [vehicleType, setVehicleType] = useState("");
  const [payNow, setPayNow] = useState(false);
  const [paymentMode, setPaymentMode] = useState("");
  const [tokenResult, setTokenResult] = useState(null);

  /* ================= MONTHLY PASS ================= */
  const [passInput, setPassInput] = useState("");
  const [passResult, setPassResult] = useState(null);
  const [showPassScanner, setShowPassScanner] = useState(false);
  const [countdown, setCountdown] = useState(null);
  const passScannerRef = useRef(null);
  const timerRef = useRef(null);

  /* ================= AMOUNT ================= */
  const entryAmount =
    vehicleType === "bike"
      ? 15
      : vehicleType === "cycle"
      ? 10
      : vehicleType === "car"
      ? 75
      : 0;

  /* ================= DAILY TOKEN SUBMIT ================= */
  const handleTokenSubmit = async () => {
    if (!vehicleNumber || !vehicleType) {
      alert("Enter vehicle number and type");
      return;
    }

    if (payNow && !paymentMode) {
      alert("Select payment mode");
      return;
    }

    const res = await createEntry(
      vehicleType,
      vehicleNumber,
      payNow ? entryAmount : 0,
      payNow ? paymentMode.toUpperCase() : null
    );

    setTokenResult(res.data);
    setTimeout(() => printTokenReceipt(res.data), 300);
    setTimeout(resetToken, 1500);
  };

  const resetToken = () => {
    setVehicleNumber("");
    setVehicleType("");
    setPayNow(false);
    setPaymentMode("");
    setTokenResult(null);
  };

  /* ================= MONTHLY PASS SCAN ================= */
  const scanMonthlyPass = async (value) => {
    if (!value) return;

    let payload = {};

    if (value.startsWith("{")) {
      try {
        payload = { pass_id: JSON.parse(value).pass_id };
      } catch {
        payload = {};
      }
    } else if (/^\d+$/.test(value)) {
      payload = { display_pass_id: Number(value) };
    } else {
      payload = { vehicle_number: value };
    }

    const res = await fetch("http://192.168.29.97:5000/api/monthly-pass/scan", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    const data = await res.json();
    setPassResult(data);

    if (data.status) {
      startAutoRefresh();
    }
  };

  /* ================= AUTO REFRESH ================= */
  const startAutoRefresh = () => {
    let sec = 30;
    setCountdown(sec);

    clearInterval(timerRef.current);
    timerRef.current = setInterval(() => {
      sec--;
      setCountdown(sec);
      if (sec === 0) {
        clearInterval(timerRef.current);
        resetPass();
      }
    }, 1000);
  };

  const resetPass = () => {
    setPassInput("");
    setPassResult(null);
    setCountdown(null);
  };

  /* ================= PASS QR CAMERA ================= */
  useEffect(() => {
    if (!showPassScanner) return;

    passScannerRef.current = new Html5QrcodeScanner(
      "pass-qr-reader",
      { fps: 10, qrbox: 250 },
      false
    );

    passScannerRef.current.render(
      (decodedText) => {
        scanMonthlyPass(decodedText);
        passScannerRef.current.clear().catch(() => {});
        passScannerRef.current = null;
        setShowPassScanner(false);
      },
      () => {}
    );

    return () => {
      if (passScannerRef.current) {
        passScannerRef.current.clear().catch(() => {});
        passScannerRef.current = null;
      }
    };
  }, [showPassScanner]);

  /* ================= TOKEN RECEIPT ================= */
  const printTokenReceipt = (d) => {
    const t = new Date(d.entry_time);
const h = d.receipt_header; // 👈 dynamic header from backend

const w = window.open("", "_blank");
w.document.write(`
  <html>
  <head>
    <title>Parking Receipt</title>
  </head>
  <body style="font-family:monospace;width:220px;text-align:center;font-size:12px">
    
    <b>${h.name}</b><br/>
    ${h.subtitle}<br/>
    ${h.address}
    <hr/>
<table style="width:100%; font-family:monospace; font-size:12px; border-collapse:collapse;">
  <tr>
    <td style="width:60px;">Vehicle</td>
    <td>: ${vehicleNumber}</td>
  </tr>
  <tr>
    <td>Type</td>
    <td>: ${vehicleType.toUpperCase()}</td>
  </tr>
  <tr>
    <td>Entry</td>
    <td style="white-space:nowrap;">: ${t.toLocaleString("en-IN")}</td>
  </tr>
  <tr>
    <td>Token</td>
    <td style="word-break:break-all;">: ${d.token}</td>
  </tr>
</table>

    <hr/>

    <img src="${d.qr_code}" width="150"/>

    <hr/>

    Paid : ₹${d.entry_paid_amount || 0}<br/>
    (${d.entry_payment_mode || "NOT PAID"})

    <hr/>

    <small>Keep receipt safe</small>

  </body>
  </html>
`);
w.document.close();
w.print();
  };

  /* ================= UI ================= */
  return (
    <div style={{ maxWidth: 500, margin: "auto" }}>
      <h2>Entry Gate</h2>

      <div style={{ display: "flex", gap: 10, marginBottom: 20 }}>
        <button onClick={() => setMode("token")}>Daily Token</button>
        <button onClick={() => setMode("pass")}>Monthly Pass</button>
      </div>

      {/* ===== DAILY TOKEN ===== */}
      {mode === "token" && (
        <>
          <input
            placeholder="Vehicle Number"
            value={vehicleNumber}
            onChange={(e) => setVehicleNumber(e.target.value)}
          />

          <select
            value={vehicleType}
            onChange={(e) => setVehicleType(e.target.value)}
          >
            <option value="">Select Vehicle</option>
            <option value="bike">Bike</option>
            <option value="cycle">Cycle</option>
            <option value="car">Car</option>
          </select>

          {!payNow && (
            <>
              <button onClick={handleTokenSubmit} style={{ width: "100%" }}>
                Generate Token (No Payment)
              </button>

              <button
                onClick={() => setPayNow(true)}
                style={{
                  width: "100%",
                  marginTop: 8,
                  background: "#007bff",
                  color: "#fff",
                }}
              >
                💳 Pay Now
              </button>
            </>
          )}

          {payNow && (
            <>
              <p>Amount: ₹{entryAmount}</p>

              <label>
                <input
                  type="radio"
                  value="cash"
                  checked={paymentMode === "cash"}
                  onChange={(e) => setPaymentMode(e.target.value)}
                />{" "}
                Cash
              </label>
              &nbsp;&nbsp;
              <label>
                <input
                  type="radio"
                  value="upi"
                  checked={paymentMode === "upi"}
                  onChange={(e) => setPaymentMode(e.target.value)}
                />{" "}
                UPI
              </label>

              {paymentMode === "upi" && (
                <div style={{ textAlign: "center", marginTop: 10 }}>
                  <img src={paytmQR} width="180" />
                </div>
              )}

              <button
                onClick={handleTokenSubmit}
                style={{ width: "100%", marginTop: 10 }}
              >
                Confirm & Generate Token
              </button>

              <button
                onClick={() => {
                  setPayNow(false);
                  setPaymentMode("");
                }}
                style={{ width: "100%", marginTop: 5 }}
              >
                Cancel
              </button>
            </>
          )}

          {tokenResult && (
            <div style={{ textAlign: "center", marginTop: 15 }}>
              <QRCodeCanvas value={tokenResult.token} size={160} />
            </div>
          )}
        </>
      )}

      {/* ===== MONTHLY PASS ===== */}
      {mode === "pass" && (
        <>
          <input
            placeholder="Scan QR / Pass ID / Vehicle Number"
            value={passInput}
            onChange={(e) => setPassInput(e.target.value)}
          />

          <button onClick={() => scanMonthlyPass(passInput)} style={{ width: "100%" }}>
            Check Pass
          </button>

          <button
            onClick={() => setShowPassScanner(!showPassScanner)}
            style={{ width: "100%", marginTop: 8 }}
          >
            {showPassScanner ? "Close Camera" : "Scan Pass QR"}
          </button>

          {showPassScanner && <div id="pass-qr-reader" style={{ marginTop: 15 }} />}

         {passResult && (
  <div
    style={{
      marginTop: 20,
      padding: 16,
      borderRadius: 10,
      border:
        passResult.badge === "GREEN"
          ? "2px solid #16a34a"
          : passResult.badge === "YELLOW"
          ? "2px solid #f59e0b"
          : "2px solid #dc2626",
      background:
        passResult.badge === "GREEN"
          ? "#dcfce7"
          : passResult.badge === "YELLOW"
          ? "#fef3c7"
          : "#fee2e2",
      textAlign: "center",
    }}
  >
    {/* STATUS ICON */}
    <div style={{ fontSize: 44, marginBottom: 6 }}>
      {passResult.badge === "GREEN" && "✅"}
      {passResult.badge === "YELLOW" && "⚠️"}
      {passResult.badge === "RED" && "❌"}
    </div>

    <h3 style={{ marginBottom: 8 }}>{passResult.message}</h3>

    {passResult.pass && (
      <div style={{ textAlign: "left", fontSize: 14 }}>
        <p><b>Pass ID:</b> {String(passResult.pass.display_pass_id).padStart(3, "0")}</p>
        <p><b>Vehicle:</b> {passResult.pass.vehicle_number}</p>
        <p><b>Type:</b> {passResult.pass.vehicle_type.toUpperCase()}</p>
        <p><b>Owner:</b> {passResult.pass.owner_name}</p>
        <p><b>Phone:</b> {passResult.pass.phone}</p>
        <p>
          <b>Valid Till:</b>{" "}
          {new Date(passResult.pass.expiry_date).toLocaleDateString("en-IN")}
        </p>
      </div>
    )}

    {countdown !== null && (
      <div style={{ fontSize: 12, marginTop: 10 }}>
        Auto refresh in {countdown}s
      </div>
    )}
  </div>
)}

        </>
      )}
    </div>
  );
}

export default EntryPage;
