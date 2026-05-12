import { useEffect, useState } from "react";
import { ShieldCheck } from "lucide-react";
import { supabase } from "./services/supabaseClient";
import { getPaymentOptions } from "./logic/rulesEngine";
import { generatePaymentSchedule } from "./logic/scheduleGenerator";

function money(value) {
  return Number(value || 0).toLocaleString("en-US", {
    style: "currency",
    currency: "USD"
  });
}

function CustomerApp() {
  const params = new URLSearchParams(window.location.search);

  const agentCode = params.get("agent") || null;
  const campaignCode = params.get("campaign") || null;

  const [step, setStep] = useState(1);

  const [email, setEmail] = useState("");
  const [dob, setDob] = useState("");
  const [last4, setLast4] = useState("");

  const [customer, setCustomer] = useState(null);
  const [options, setOptions] = useState(null);
  const [campaign, setCampaign] = useState(null);

  const [selectedPayments, setSelectedPayments] = useState(1);
  const [paymentMethod, setPaymentMethod] = useState("");
  const [startDate, setStartDate] = useState("");
  const [schedule, setSchedule] = useState([]);

  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    async function loadCampaign() {
      if (!campaignCode) return;

      const { data } = await supabase
        .from("campaigns")
        .select("*")
        .eq("campaign_code", campaignCode)
        .eq("is_active", true)
        .limit(1)
        .maybeSingle();

      if (data) {
        setCampaign(data);
      }
    }

    loadCampaign();
  }, [campaignCode]);

  async function verifyCustomer() {
    setLoading(true);
    setMessage("");

    const formattedDob = dob
      ? new Date(dob).toISOString().split("T")[0]
      : "";

    const { data, error } = await supabase
      .from("customer_accounts")
      .select("*")
      .eq("email", email.trim().toLowerCase())
      .eq("dob", formattedDob)
      .eq("last4", last4.trim())
      .limit(1)
      .maybeSingle();

    if (error || !data) {
      setMessage(
        "We could not verify your account. Please review your information."
      );
      setLoading(false);
      return;
    }

    const ruleResult = getPaymentOptions({
      daysPastDue: Number(data.days_past_due),
      balance: Number(data.current_balance),
      riskStatus: data.risk_status,
      achStatus: data.ach_status
    });

    setCustomer(data);
    setOptions(ruleResult);
    setStep(2);
    setLoading(false);
  }

  function getMaxPaymentsAllowed() {
    if (!options) return 1;

    const ruleMax = Number(options.maxPayments || 1);

    if (
      campaign?.max_payments &&
      Number(campaign.max_payments) > 0
    ) {
      return Math.min(ruleMax, Number(campaign.max_payments));
    }

    return ruleMax;
  }

  function calculateOfferAmount() {
    if (!customer) return 0;

    let amount = Number(customer.current_balance || 0);

    if (campaign?.discount_percent) {
      amount =
        amount -
        amount * (Number(campaign.discount_percent) / 100);
    }

    return Math.max(amount, 0);
  }

  function createSchedule() {
    if (!paymentMethod) {
      alert("Please select a payment method.");
      return;
    }

    if (!startDate) {
      alert("Please select a payment start date.");
      return;
    }

    const generated = generatePaymentSchedule(
      calculateOfferAmount(),
      Number(selectedPayments),
      startDate,
      customer?.pay_frequency || "monthly"
    );

    setSchedule(generated);
    setStep(3);
  }

  async function acceptArrangement() {
    setLoading(true);

    const totalAmount = schedule.reduce(
      (sum, item) => sum + Number(item.amount),
      0
    );

    const { error } = await supabase.from("arrangements").insert([
      {
        customer_account_id: customer.id,
        arrangement_type: "payment_arrangement",
        payment_method: paymentMethod,
        number_of_payments: Number(selectedPayments),
        frequency: customer?.pay_frequency || "monthly",
        start_date: startDate,
        total_amount: totalAmount,
        status: "accepted",
        agent_code: agentCode,
        campaign_code: campaignCode
      }
    ]);

    if (error) {
      setMessage("Could not save arrangement.");
      setLoading(false);
      return;
    }

    setStep(4);
    setLoading(false);
  }

  const offerAmount = calculateOfferAmount();
  const maxPaymentsAllowed = getMaxPaymentsAllowed();

  return (
    <div style={styles.page}>
      <div style={styles.hero}>
        <div style={styles.logoRow}>
          <div style={styles.logoIcon}>
            <ShieldCheck size={42} color="white" />
          </div>

          <div>
            <h1 style={styles.logo}>SMARTREPAY</h1>
            <p style={styles.logoSub}>
              Secure Payment Arrangement Portal
            </p>
          </div>
        </div>
      </div>

      <div style={styles.container}>
        {campaign && (
          <div style={styles.offerBanner}>
            <div style={styles.offerBadge}>
              LIMITED-TIME OFFER
            </div>

            <h2 style={styles.offerTitle}>
              Save {campaign.discount_percent || 0}% Today
            </h2>

            <p style={styles.offerText}>
              {campaign.banner_message}
            </p>
          </div>
        )}

        {step === 1 && (
          <div style={styles.card}>
            <h2 style={styles.title}>
              Verify Your Account
            </h2>

            <p style={styles.subtitle}>
              Enter your information below to securely
              view your available payment options.
            </p>

            <label style={styles.label}>
              Email Address
            </label>

            <input
              style={styles.input}
              placeholder="example@email.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />

            <label style={styles.label}>
              Date of Birth
            </label>

            <input
              style={styles.input}
              type="date"
              value={dob}
              onChange={(e) => setDob(e.target.value)}
            />

            <p style={styles.helperText}>
              Please select your date of birth using
              the calendar field above.
            </p>

            <label style={styles.label}>
              Last 4 Digits
            </label>

            <input
              style={styles.input}
              placeholder="Last 4 digits"
              maxLength={4}
              value={last4}
              onChange={(e) => setLast4(e.target.value)}
            />

            {message && (
              <div style={styles.errorBox}>
                {message}
              </div>
            )}

            <button
              style={styles.primaryButton}
              onClick={verifyCustomer}
            >
              {loading
                ? "Verifying..."
                : "View My Options"}
            </button>
          </div>
        )}

        {step === 2 && customer && options && (
          <>
            <div style={styles.card}>
              <h2 style={styles.title}>
                Welcome, {customer.full_name}
              </h2>

              <div style={styles.summaryGrid}>
                <div style={styles.summaryCard}>
                  <span>Balance</span>
                  <strong>
                    {money(customer.current_balance)}
                  </strong>
                </div>

                <div style={styles.summaryCard}>
                  <span>Days Past Due</span>
                  <strong>
                    {customer.days_past_due}
                  </strong>
                </div>

                <div style={styles.summaryCard}>
                  <span>Payment Frequency</span>
                  <strong>
                    {customer.pay_frequency}
                  </strong>
                </div>
              </div>
            </div>

            <div style={styles.card}>
              <div style={styles.offerCard}>
                <div style={styles.offerSmallBadge}>
                  YOUR OFFER
                </div>

                <h2 style={styles.offerAmount}>
                  {money(offerAmount)}
                </h2>

                {campaign?.discount_percent > 0 && (
                  <p style={styles.offerDescription}>
                    Includes a{" "}
                    {campaign.discount_percent}% savings
                    opportunity.
                  </p>
                )}
              </div>

              <h3 style={styles.sectionTitle}>
                Select Payment Option
              </h3>

              {Array.from(
                { length: maxPaymentsAllowed },
                (_, i) => (
                  <div
                    key={i}
                    style={{
                      ...styles.optionCard,
                      ...(selectedPayments === i + 1
                        ? styles.selectedOption
                        : {})
                    }}
                    onClick={() =>
                      setSelectedPayments(i + 1)
                    }
                  >
                    <h3>
                      {i + 1} Payment
                      {i + 1 > 1 ? "s" : ""}
                    </h3>

                    <p>
                      {money(
                        offerAmount / (i + 1)
                      )}{" "}
                      per payment
                    </p>
                  </div>
                )
              )}

              <h3 style={styles.sectionTitle}>
                Payment Method
              </h3>

              {options.methods.map((method) => (
                <div
                  key={method}
                  style={{
                    ...styles.optionCard,
                    ...(paymentMethod === method
                      ? styles.selectedOption
                      : {})
                  }}
                  onClick={() =>
                    setPaymentMethod(method)
                  }
                >
                  {paymentMethod === method
                    ? "● "
                    : "○ "}
                  {method}
                </div>
              ))}

              <label style={styles.label}>
                Payment Start Date
              </label>

              <input
                style={styles.input}
                type="date"
                value={startDate}
                onChange={(e) =>
                  setStartDate(e.target.value)
                }
              />

              <button
                style={styles.primaryButton}
                onClick={createSchedule}
              >
                Review My Schedule
              </button>
            </div>
          </>
        )}

        {step === 3 && (
          <div style={styles.card}>
            <h2 style={styles.title}>
              Review Payment Schedule
            </h2>

            {schedule.map((item) => (
              <div
                key={item.paymentNumber}
                style={styles.scheduleRow}
              >
                <div>
                  <strong>
                    Payment #{item.paymentNumber}
                  </strong>
                  <br />
                  {item.paymentDate}
                </div>

                <strong>
                  {money(item.amount)}
                </strong>
              </div>
            ))}

            <button
              style={styles.primaryButton}
              onClick={acceptArrangement}
            >
              {loading
                ? "Saving..."
                : "Accept Arrangement"}
            </button>
          </div>
        )}

        {step === 4 && (
          <div style={styles.successCard}>
            <h2 style={styles.successTitle}>
              Arrangement Confirmed
            </h2>

            <p style={styles.successText}>
              Your payment arrangement has been
              accepted successfully.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

const styles = {
  page: {
    minHeight: "100vh",
    background:
      "linear-gradient(180deg,#e7f8ef 0%,#f8fafc 45%,#ffffff 100%)",
    fontFamily: "Arial",
    paddingBottom: 60
  },

  hero: {
    paddingTop: 40,
    paddingBottom: 20,
    textAlign: "center"
  },

  logoRow: {
    display: "flex",
    justifyContent: "center",
    alignItems: "center",
    gap: 18
  },

  logoIcon: {
    width: 70,
    height: 70,
    borderRadius: 20,
    background:
      "linear-gradient(135deg,#006b3f,#00b86b)",
    display: "flex",
    justifyContent: "center",
    alignItems: "center",
    boxShadow: "0 10px 25px rgba(0,107,63,0.3)"
  },

  logo: {
    margin: 0,
    color: "#006b3f",
    fontSize: 48,
    fontWeight: "bold"
  },

  logoSub: {
    marginTop: 6,
    color: "#64748b",
    fontSize: 16
  },

  container: {
    maxWidth: 760,
    margin: "0 auto",
    padding: "0 20px"
  },

  offerBanner: {
    background:
      "linear-gradient(135deg,#006b3f,#0ea55f)",
    color: "white",
    borderRadius: 28,
    padding: 32,
    marginBottom: 24,
    textAlign: "center",
    boxShadow: "0 20px 40px rgba(0,107,63,0.25)"
  },

  offerBadge: {
    display: "inline-block",
    background: "#facc15",
    color: "#111827",
    padding: "8px 18px",
    borderRadius: 999,
    fontWeight: "bold",
    marginBottom: 14
  },

  offerTitle: {
    fontSize: 42,
    margin: 0
  },

  offerText: {
    marginTop: 10,
    fontSize: 18,
    opacity: 0.95
  },

  card: {
    background: "white",
    borderRadius: 30,
    padding: 34,
    marginBottom: 24,
    boxShadow: "0 15px 35px rgba(15,23,42,0.08)"
  },

  title: {
    marginTop: 0,
    marginBottom: 10,
    color: "#0f172a"
  },

  subtitle: {
    color: "#64748b",
    lineHeight: 1.5,
    marginBottom: 28
  },

  label: {
    display: "block",
    fontWeight: "bold",
    marginBottom: 8
  },

  helperText: {
    marginTop: -6,
    marginBottom: 18,
    fontSize: 13,
    color: "#64748b"
  },

  input: {
    width: "100%",
    padding: 16,
    borderRadius: 16,
    border: "1px solid #d1d5db",
    fontSize: 16,
    marginBottom: 16,
    boxSizing: "border-box"
  },

  primaryButton: {
    width: "100%",
    padding: 18,
    background:
      "linear-gradient(135deg,#006b3f,#0ea55f)",
    color: "white",
    border: "none",
    borderRadius: 18,
    fontSize: 18,
    fontWeight: "bold",
    cursor: "pointer",
    marginTop: 10,
    boxShadow: "0 12px 25px rgba(0,107,63,0.25)"
  },

  errorBox: {
    background: "#fee2e2",
    color: "#b91c1c",
    padding: 14,
    borderRadius: 14,
    marginBottom: 16,
    fontWeight: "bold"
  },

  summaryGrid: {
    display: "grid",
    gridTemplateColumns:
      "repeat(auto-fit,minmax(180px,1fr))",
    gap: 16
  },

  summaryCard: {
    background: "#f8fafc",
    padding: 18,
    borderRadius: 18,
    border: "1px solid #e5e7eb",
    display: "flex",
    flexDirection: "column",
    gap: 6
  },

  offerCard: {
    background:
      "linear-gradient(135deg,#ecfdf5,#ffffff)",
    border: "2px solid #86efac",
    borderRadius: 24,
    padding: 28,
    textAlign: "center",
    marginBottom: 24
  },

  offerSmallBadge: {
    display: "inline-block",
    background: "#dcfce7",
    color: "#166534",
    padding: "6px 14px",
    borderRadius: 999,
    fontWeight: "bold",
    marginBottom: 12
  },

  offerAmount: {
    fontSize: 48,
    color: "#006b3f",
    margin: 0
  },

  offerDescription: {
    color: "#166534",
    marginTop: 10
  },

  sectionTitle: {
    marginTop: 20,
    marginBottom: 14
  },

  optionCard: {
    border: "1px solid #d1d5db",
    borderRadius: 18,
    padding: 22,
    marginBottom: 14,
    cursor: "pointer",
    transition: "all 0.2s"
  },

  selectedOption: {
    border: "2px solid #0ea55f",
    background: "#ecfdf5"
  },

  scheduleRow: {
    display: "flex",
    justifyContent: "space-between",
    padding: "18px 0",
    borderBottom: "1px solid #e5e7eb"
  },

  successCard: {
    background:
      "linear-gradient(135deg,#006b3f,#0ea55f)",
    color: "white",
    padding: 40,
    borderRadius: 30,
    textAlign: "center",
    boxShadow: "0 20px 40px rgba(0,107,63,0.3)"
  },

  successTitle: {
    fontSize: 36,
    marginBottom: 10
  },

  successText: {
    fontSize: 18,
    opacity: 0.95
  }
};

export default CustomerApp;