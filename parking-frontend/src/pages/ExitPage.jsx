import { useEffect, useRef, useState } from "react";
import axios from "axios";
import { Html5QrcodeScanner } from "html5-qrcode";
import paytmQR from "../assets/paytm-qr.png";

function ExitPage() {
  const [input, setInput] = useState("");
  const [exitData, setExitData] = useState(null);
  const [paymentMode, setPaymentMode] = useState("");
  const [showScanner, setShowScanner] = useState(false);
  const [countdown, setCountdown] = useState(null);
  const [receiptHeader, setReceiptHeader] = useState(null);

  const scannerRef = useRef(null);
  const timerRef = useRef(null);

  /* ================= LOAD RECEIPT HEADER ================= */
  useEffect(() => {
    const pin = localStorage.getItem("admin_pin");
    if (!pin) return;

    axios
      .get("http://192.168.29.97:5000/admin/profile", {
        headers: { "x-admin-pin": pin },
      })
      .then((res) => setReceiptHeader(res.data))
      .catch(() => {});
  }, []);

  /* ================= RESET ================= */
  const resetPage = () => {
    setInput("");
    setExitData(null);
    setPaymentMode("");
    setShowScanner(false);
    setCountdown(null);

    if (timerRef.current) clearInterval(timerRef.current);
    timerRef.current = null;

    if (scannerRef.current) {
      scannerRef.current.clear().catch(() => {});
      scannerRef.current = null;
    }
  };

  /* ================= AUTO RESET (30s) ================= */
  const startAutoReset = () => {
    let sec = 30;
    setCountdown(sec);

    if (timerRef.current) clearInterval(timerRef.current);

    timerRef.current = setInterval(() => {
      sec--;
      setCountdown(sec);
      if (sec <= 0) {
        clearInterval(timerRef.current);
        resetPage();
      }
    }, 1000);
  };

  /* ================= LOOKUP EXIT ================= */
  const lookupExit = async (value) => {
    if (!value) return;

    const payload = {};

    if (value.startsWith("{")) {
      try {
        payload.token = JSON.parse(value).token;
      } catch {
        payload.token = value;
      }
    } else if (value.includes("-")) {
      payload.token = value;
    } else {
      payload.vehicle_number = value;
    }

    try {
      const res = await axios.post(
        "http://192.168.29.97:5000/exit/lookup",
        payload
      );

      const data = {
        ...res.data,
        token: res.data.token,
        paid_at_entry: Number(res.data.paid_at_entry || 0),
        balance_amount: Number(res.data.balance_amount || 0),
        paid_at_exit: Number(res.data.paid_at_exit || 0),
        exit_time: res.data.exit_time || new Date(),
      };

      setExitData(data);
      setShowScanner(false);

      if (data.already_paid) {
        startAutoReset();
      }
    } catch {
      alert("No active entry found or already exited");
    }
  };

  /* ================= QR SCANNER ================= */
  useEffect(() => {
    if (!showScanner) return;

    scannerRef.current = new Html5QrcodeScanner(
      "qr-reader",
      { fps: 10, qrbox: 250 },
      false
    );

    scannerRef.current.render(
      (decodedText) => {
        lookupExit(decodedText);
        scannerRef.current.clear().catch(() => {});
        scannerRef.current = null;
      },
      () => {}
    );

    return () => {
      if (scannerRef.current) {
        scannerRef.current.clear().catch(() => {});
        scannerRef.current = null;
      }
    };
  }, [showScanner]);

  /* ================= CONFIRM EXIT ================= */
  const confirmExit = async () => {
    if (exitData.balance_amount > 0 && !paymentMode) {
      alert("Select payment mode");
      return;
    }

    try {
      await axios.post("http://192.168.29.97:5000/exit/confirm", {
        entry_id: exitData.entry_id,
        payment_mode:
          exitData.balance_amount === 0
            ? "NO_PAYMENT"
            : paymentMode.toUpperCase(),
      });

      setExitData((prev) => ({
        ...prev,
        already_paid: true,
        paid_at_exit: prev.balance_amount,
        balance_amount: 0,
        exit_time: new Date(),
      }));

      startAutoReset();
    } catch {
      alert("Exit confirmation failed");
    }
  };

  /* ================= PRINT RECEIPT ================= */
 
/* ================= EXIT PRINT RECEIPT (FINAL FIX) ================= */
const printReceipt = () => {
  if (!exitData) return;

  const h = receiptHeader || {
    parking_board_name: "SOUTHERN RAILWAY",
    parking_stand_name: "ST. MOUNT PARKING STAND",
    parking_address: "EVER GREEN HOMES",
  };

  const w = window.open("", "_blank");
  w.document.write(`
    <html>
    <body style="
      font-family: monospace;
      width: 220px;
      font-size: 12px;
      text-align: center;
    ">

    ${h.parking_board_name}<br/>
    ${h.parking_address}<br/>
    ${h.parking_stand_name}<br/>
    --------------------------------

    <div style="text-align:left;">
      Vehicle : ${exitData.vehicle_number}<br/>
      Type    : ${exitData.vehicle_type.toUpperCase()}<br/>
      Entry   : ${new Date(exitData.entry_time).toLocaleString("en-IN")}<br/>
      Exit    : ${new Date(exitData.exit_time).toLocaleString("en-IN")}<br/>
    </div>

    --------------------------------

    <div style="text-align:left;">
      Total        : ₹ ${exitData.total_amount}<br/>
      Paid @ Entry : ₹ ${exitData.paid_at_entry}<br/>
      Paid @ Exit  : ₹ ${exitData.paid_at_exit}<br/>
      Balance      : ₹ 0
    </div>

    --------------------------------
    Thank you. Drive safely!

    </body>
    </html>
  `);

  w.document.close();
  w.print();
};


  /* ================= UI ================= */
  return (
    <div style={{ maxWidth: 600, margin: "auto" }}>
      <h2>Vehicle Exit (Daily Token)</h2>

      {!exitData && (
        <>
          <input
            placeholder="Scan QR / Enter Token / Vehicle Number"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            style={{ width: "100%", padding: 10 }}
          />
          <br /><br />
          <button onClick={() => lookupExit(input)}>Find Vehicle</button>
          &nbsp;&nbsp;
          <button onClick={() => setShowScanner(!showScanner)}>
            {showScanner ? "Close Scanner" : "Scan QR"}
          </button>
          {showScanner && <div id="qr-reader" style={{ marginTop: 20 }} />}
        </>
      )}

      {exitData && (
        <div style={{ marginTop: 20 }}>
          <h3>Exit Details</h3>

          {exitData.already_paid && (
            <div
              style={{
                background: "#d4edda",
                border: "1px solid #28a745",
                padding: 10,
                marginBottom: 10,
                color: "#155724",
              }}
            >
              <b>PAID ✅</b>
              {countdown !== null && (
                <div>Auto refresh in {countdown}s</div>
              )}
            </div>
          )}

          <p><b>Vehicle:</b> {exitData.vehicle_number}</p>
          <p><b>Type:</b> {exitData.vehicle_type.toUpperCase()}</p>
          <p><b>Entry:</b> {new Date(exitData.entry_time).toLocaleString("en-IN")}</p>
          <p><b>Exit:</b> {new Date(exitData.exit_time).toLocaleString("en-IN")}</p>

          <hr />

          <p><b>Total:</b> ₹{exitData.total_amount}</p>
          <p><b>Paid @ Entry:</b> ₹{exitData.paid_at_entry}</p>
          <p><b>Paid @ Exit:</b> ₹{exitData.paid_at_exit}</p>
          <p><b>Balance:</b> ₹{exitData.balance_amount}</p>

          {!exitData.already_paid && exitData.balance_amount > 0 && (
            <>
              <label>
                <input
                  type="radio"
                  checked={paymentMode === "cash"}
                  onChange={() => setPaymentMode("cash")}
                /> Cash
              </label>
              &nbsp;&nbsp;
              <label>
                <input
                  type="radio"
                  checked={paymentMode === "upi"}
                  onChange={() => setPaymentMode("upi")}
                /> UPI
              </label>

              {paymentMode === "upi" && (
                <div style={{ textAlign: "center", marginTop: 10 }}>
                  <img src={paytmQR} width="200" />
                </div>
              )}

              <br />
              <button onClick={confirmExit}>Confirm Exit</button>
            </>
          )}

          <br /><br />

          {(exitData.already_paid || exitData.balance_amount === 0) && (
            <>
              <button onClick={printReceipt}>🖨 Print Receipt</button>
              &nbsp;&nbsp;
              <button onClick={resetPage}>❌ Close</button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

export default ExitPage;
