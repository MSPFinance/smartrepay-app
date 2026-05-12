import { useEffect, useMemo, useState } from "react";
import { supabase } from "./services/supabaseClient";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
  Legend
} from "recharts";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import * as XLSX from "xlsx";
import { ShieldCheck } from "lucide-react";
const COLORS = ["#006b3f", "#0ea5e9", "#f59e0b", "#ef4444", "#8b5cf6"];

function money(value) {
  return Number(value || 0).toLocaleString("en-US", {
    style: "currency",
    currency: "USD"
  });
}

function getDpdCategory(dpd) {
  const value = Number(dpd || 0);
  if (value <= 15) return "0-15";
  if (value <= 29) return "16-29";
  if (value <= 59) return "30-59";
  if (value <= 89) return "60-89";
  if (value <= 364) return "90-364";
  return "365+";
}

const blankCampaign = {
  campaign_code: "",
  campaign_name: "",
  banner_message: "",
  start_date: "",
  end_date: "",
  is_active: true,
  discount_percent: 0,
  waive_nsf_fee_type: "none",
  waive_nsf_fee_value: 0,
  charge_principal_only: false,
  max_payments: "",
  min_dpd: 0,
  max_dpd: 9999,
  eligible_pay_frequency: "",
  eligible_risk_status: "",
  min_balance: 0,
  max_balance: 999999
};

const blankDpdRule = {
  rule_name: "",
  min_dpd: 0,
  max_dpd: 29,
  max_payments: 3,
  is_active: true
};

const blankSettlementRule = {
  rule_name: "",
  min_dpd: 365,
  max_dpd: 9999,
  settlement_type: "principal_plus_finance_fee",
  discount_percent: 0,
  waive_nsf_fee_type: "none",
  waive_nsf_fee_value: 0,
  charge_principal_only: false,
  eligible_pay_frequency: "",
  eligible_risk_status: "",
  min_balance: 0,
  max_balance: 999999,
  is_active: true
};

export default function AdminDashboard({ currentUser }) {
  const isAdmin = currentUser?.role === "admin";
  const isManager = currentUser?.role === "manager";
  const isQA = currentUser?.role === "qa";
  const isAgent = currentUser?.role === "agent";

  const canManageUsers = isAdmin || isManager;
  const canViewRules = isAdmin || isManager || isQA;
  const canManageRules = isAdmin || isManager;
  const restrictedAgentCode = isAgent ? currentUser?.agent_code : null;

  const [tab, setTab] = useState("dashboard");

  const [arrangements, setArrangements] = useState([]);
  const [visits, setVisits] = useState([]);
  const [users, setUsers] = useState([]);
  const [campaigns, setCampaigns] = useState([]);
  const [dpdRules, setDpdRules] = useState([]);
  const [settlementRules, setSettlementRules] = useState([]);

  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [agentFilter, setAgentFilter] = useState("");
  const [campaignFilter, setCampaignFilter] = useState("");
  const [dpdFilters, setDpdFilters] = useState([]);

  const [drilldownTitle, setDrilldownTitle] = useState("");
  const [drilldownRows, setDrilldownRows] = useState([]);

  const [newUser, setNewUser] = useState({
    email: "",
    full_name: "",
    role: "agent",
    agent_code: "",
    is_active: true
  });

  const [newCampaign, setNewCampaign] = useState(blankCampaign);
  const [newDpdRule, setNewDpdRule] = useState(blankDpdRule);
  const [newSettlementRule, setNewSettlementRule] =
    useState(blankSettlementRule);

  async function loadData() {
    const arrangementsResult = await supabase
      .from("arrangements")
      .select(`
        *,
        customer_accounts (
          full_name,
          email,
          days_past_due
        )
      `)
      .order("created_at", { ascending: false });

    const visitsResult = await supabase
      .from("portal_visits")
      .select("*")
      .order("created_at", { ascending: false });

    const usersResult = await supabase
      .from("app_users")
      .select("*")
      .order("created_at", { ascending: false });

    const campaignsResult = await supabase
      .from("campaigns")
      .select("*")
      .order("created_at", { ascending: false });

    const dpdResult = await supabase
      .from("dpd_rules")
      .select("*")
      .order("min_dpd", { ascending: true });

    const settlementResult = await supabase
      .from("settlement_rules")
      .select("*")
      .order("min_dpd", { ascending: true });

    if (!arrangementsResult.error) setArrangements(arrangementsResult.data || []);
    else console.error(arrangementsResult.error);

    if (!visitsResult.error) setVisits(visitsResult.data || []);
    else console.error(visitsResult.error);

    if (!usersResult.error) setUsers(usersResult.data || []);
    else console.error(usersResult.error);

    if (!campaignsResult.error) setCampaigns(campaignsResult.data || []);
    else console.error(campaignsResult.error);

    if (!dpdResult.error) setDpdRules(dpdResult.data || []);
    else console.error(dpdResult.error);

    if (!settlementResult.error) setSettlementRules(settlementResult.data || []);
    else console.error(settlementResult.error);
  }

  useEffect(() => {
    loadData();
  }, []);

  function toggleDpd(value) {
    setDpdFilters((prev) =>
      prev.includes(value) ? prev.filter((x) => x !== value) : [...prev, value]
    );
  }

  function clearFilters() {
    setFromDate("");
    setToDate("");
    setAgentFilter("");
    setCampaignFilter("");
    setDpdFilters([]);
    setDrilldownTitle("");
    setDrilldownRows([]);
  }

  function dateFilter(item) {
    const created = item.created_at ? new Date(item.created_at) : null;

    if (fromDate && created < new Date(fromDate)) return false;

    if (toDate) {
      const end = new Date(toDate);
      end.setHours(23, 59, 59, 999);
      if (created > end) return false;
    }

    return true;
  }

  const filteredArrangements = useMemo(() => {
    return arrangements.filter((item) => {
      if (!dateFilter(item)) return false;

      if (restrictedAgentCode && item.agent_code !== restrictedAgentCode) {
        return false;
      }

      if (agentFilter && item.agent_code !== agentFilter) return false;
      if (campaignFilter && item.campaign_code !== campaignFilter) return false;

      const dpdCategory = getDpdCategory(item.customer_accounts?.days_past_due);

      if (dpdFilters.length > 0 && !dpdFilters.includes(dpdCategory)) {
        return false;
      }

      return true;
    });
  }, [
    arrangements,
    fromDate,
    toDate,
    agentFilter,
    campaignFilter,
    dpdFilters,
    restrictedAgentCode
  ]);

  const filteredVisits = useMemo(() => {
    return visits.filter((item) => {
      if (!dateFilter(item)) return false;

      if (restrictedAgentCode && item.agent_code !== restrictedAgentCode) {
        return false;
      }

      if (agentFilter && item.agent_code !== agentFilter) return false;
      if (campaignFilter && item.campaign_code !== campaignFilter) return false;

      return true;
    });
  }, [visits, fromDate, toDate, agentFilter, campaignFilter, restrictedAgentCode]);

  const totalAmount = filteredArrangements.reduce(
    (sum, item) => sum + Number(item.total_amount || 0),
    0
  );

  const acceptedCount = filteredArrangements.filter(
    (x) => x.status === "accepted"
  ).length;

  const totalVisits = filteredVisits.length;
  const notAccepted = Math.max(totalVisits - acceptedCount, 0);

  const conversionRate =
    totalVisits > 0 ? ((acceptedCount / totalVisits) * 100).toFixed(1) : "0";

  const notAcceptedVisits = filteredVisits.filter(
    (visit) => visit.visit_status !== "accepted"
  );

  const paymentMethodData = Object.entries(
    filteredArrangements.reduce((acc, item) => {
      const key = item.payment_method || "Unknown";
      acc[key] = (acc[key] || 0) + 1;
      return acc;
    }, {})
  ).map(([name, value]) => ({ name, value }));

  const agentData = Object.entries(
    filteredArrangements.reduce((acc, item) => {
      const key = item.agent_code || "No Agent";
      acc[key] = (acc[key] || 0) + Number(item.total_amount || 0);
      return acc;
    }, {})
  ).map(([name, value]) => ({ name, value }));

  const campaignData = Object.entries(
    filteredArrangements.reduce((acc, item) => {
      const key = item.campaign_code || "No Campaign";
      acc[key] = (acc[key] || 0) + Number(item.total_amount || 0);
      return acc;
    }, {})
  ).map(([name, value]) => ({ name, value }));

  const acceptedVsNotAcceptedData = [
    { name: "Accepted", value: acceptedCount },
    { name: "Not Accepted", value: notAccepted }
  ];

  function formatArrangementRow(item) {
    return {
      customer: item.customer_accounts?.full_name || "N/A",
      email: item.customer_accounts?.email || "",
      dpd: item.customer_accounts?.days_past_due || "",
      arrangementType: item.arrangement_type || "",
      paymentMethod: item.payment_method || "",
      payments: item.number_of_payments || "",
      amount: money(item.total_amount),
      agent: item.agent_code || "",
      campaign: item.campaign_code || "",
      status: item.status || "",
      created: item.created_at ? new Date(item.created_at).toLocaleString() : ""
    };
  }

  function formatVisitRow(item) {
    return {
      customer: "Visitor",
      email: item.email || "",
      dpd: "",
      arrangementType: "",
      paymentMethod: "",
      payments: "",
      amount: "",
      agent: item.agent_code || "",
      campaign: item.campaign_code || "",
      status: item.visit_status || "visited",
      created: item.created_at ? new Date(item.created_at).toLocaleString() : ""
    };
  }

  function handleAcceptedPieClick(data) {
    if (!data?.name) return;

    if (data.name === "Accepted") {
      setDrilldownTitle("Accepted Arrangements");
      setDrilldownRows(filteredArrangements.map(formatArrangementRow));
    } else {
      setDrilldownTitle("Visitors / Customers Who Did Not Accept");
      setDrilldownRows(notAcceptedVisits.map(formatVisitRow));
    }
  }

  function handleAgentClick(data) {
    const agent = data?.activeLabel;
    if (!agent) return;

    const rows = filteredArrangements
      .filter((item) => (item.agent_code || "No Agent") === agent)
      .map(formatArrangementRow);

    setDrilldownTitle(`Agent Performance: ${agent}`);
    setDrilldownRows(rows);
  }

  function handleCampaignClick(data) {
    const campaign = data?.activeLabel;
    if (!campaign) return;

    const rows = filteredArrangements
      .filter((item) => (item.campaign_code || "No Campaign") === campaign)
      .map(formatArrangementRow);

    setDrilldownTitle(`Campaign Performance: ${campaign}`);
    setDrilldownRows(rows);
  }

  function buildRows() {
    return filteredArrangements.map((item) => ({
      Customer: item.customer_accounts?.full_name || "N/A",
      Email: item.customer_accounts?.email || "",
      DPD: item.customer_accounts?.days_past_due || "",
      DPD_Category: getDpdCategory(item.customer_accounts?.days_past_due),
      Arrangement_Type: item.arrangement_type || "",
      Payment_Method: item.payment_method || "",
      Payments: item.number_of_payments || "",
      Total_Amount: Number(item.total_amount || 0),
      Agent: item.agent_code || "",
      Campaign: item.campaign_code || "",
      Status: item.status || "",
      Created: item.created_at
        ? new Date(item.created_at).toLocaleDateString()
        : ""
    }));
  }

  function downloadExcel() {
    const workbook = XLSX.utils.book_new();

    const summary = [
      ["SMARTREPAY Admin Report"],
      ["Generated", new Date().toLocaleString()],
      ["User", currentUser?.full_name || ""],
      ["Role", currentUser?.role || ""],
      ["Total Link Visits", totalVisits],
      ["Accepted Arrangements", acceptedCount],
      ["Not Accepted", notAccepted],
      ["Conversion Rate", `${conversionRate}%`],
      ["Total Amount Created", totalAmount],
      []
    ];

    XLSX.utils.book_append_sheet(
      workbook,
      XLSX.utils.aoa_to_sheet(summary),
      "Summary"
    );

    XLSX.utils.book_append_sheet(
      workbook,
      XLSX.utils.json_to_sheet(buildRows()),
      "Arrangements"
    );

    XLSX.writeFile(workbook, "SMARTREPAY_Report.xlsx");
  }

  function downloadPDF() {
    const doc = new jsPDF("landscape");

    doc.setFontSize(18);
    doc.text("SMARTREPAY Admin Report", 14, 18);

    doc.setFontSize(10);
    doc.text(`Generated: ${new Date().toLocaleString()}`, 14, 28);
    doc.text(`User: ${currentUser?.full_name || ""}`, 14, 36);
    doc.text(`Role: ${currentUser?.role || ""}`, 14, 44);
    doc.text(`Total Link Visits: ${totalVisits}`, 14, 52);
    doc.text(`Accepted Arrangements: ${acceptedCount}`, 14, 60);
    doc.text(`Conversion Rate: ${conversionRate}%`, 14, 68);
    doc.text(`Total Amount Created: ${money(totalAmount)}`, 14, 76);

    autoTable(doc, {
      startY: 86,
      head: [[
        "Customer",
        "Email",
        "DPD",
        "Type",
        "Method",
        "Payments",
        "Total",
        "Agent",
        "Campaign",
        "Status"
      ]],
      body: filteredArrangements.map((item) => [
        item.customer_accounts?.full_name || "",
        item.customer_accounts?.email || "",
        item.customer_accounts?.days_past_due || "",
        item.arrangement_type || "",
        item.payment_method || "",
        item.number_of_payments || "",
        money(item.total_amount),
        item.agent_code || "",
        item.campaign_code || "",
        item.status || ""
      ]),
      styles: { fontSize: 8 },
      headStyles: { fillColor: [0, 107, 63] }
    });

    doc.save("SMARTREPAY_Report.pdf");
  }

  async function createUser() {
    if (!canManageUsers) return;

    if (!newUser.email || !newUser.full_name || !newUser.agent_code) {
      alert("Email, full name, and agent code are required.");
      return;
    }

    const payload = {
      email: newUser.email.trim().toLowerCase(),
      full_name: newUser.full_name,
      role: newUser.role,
      agent_code: newUser.agent_code.trim().toLowerCase(),
      is_active: newUser.is_active
    };

    const { error } = await supabase.from("app_users").insert([payload]);

    if (error) {
      console.error(error);
      alert(error.message || "Could not create user.");
      return;
    }

    setNewUser({
      email: "",
      full_name: "",
      role: "agent",
      agent_code: "",
      is_active: true
    });

    loadData();
  }

  async function updateUser(id, field, value) {
    if (!canManageUsers) return;

    const { error } = await supabase
      .from("app_users")
      .update({ [field]: value })
      .eq("id", id);

    if (error) {
      console.error(error);
      alert(error.message || "Could not update user.");
      return;
    }

    loadData();
  }

  async function deleteUser(id) {
    if (!isAdmin) return;

    if (!window.confirm("Are you sure you want to delete this user?")) return;

    const { error } = await supabase.from("app_users").delete().eq("id", id);

    if (error) {
      console.error(error);
      alert(error.message || "Could not delete user.");
      return;
    }

    loadData();
  }

  async function createCampaign() {
    if (!canManageRules) return;

    if (!newCampaign.campaign_code || !newCampaign.campaign_name) {
      alert("Campaign code and campaign name are required.");
      return;
    }

    const payload = {
      ...newCampaign,
      campaign_code: newCampaign.campaign_code.trim().toLowerCase(),
      campaign_name: newCampaign.campaign_name.trim(),
      start_date: newCampaign.start_date || null,
      end_date: newCampaign.end_date || null,
      eligible_pay_frequency: newCampaign.eligible_pay_frequency || null,
      eligible_risk_status: newCampaign.eligible_risk_status || null,
      max_payments:
        newCampaign.max_payments === "" ? null : Number(newCampaign.max_payments)
    };

    const { error } = await supabase.from("campaigns").insert([payload]);

    if (error) {
      console.error("Campaign create error:", error);
      alert(error.message || "Could not create campaign.");
      return;
    }

    setNewCampaign(blankCampaign);
    loadData();
  }

  async function updateCampaign(id, field, value) {
    if (!canManageRules) return;

    const cleanValue =
      value === "" &&
      [
        "start_date",
        "end_date",
        "eligible_pay_frequency",
        "eligible_risk_status",
        "max_payments"
      ].includes(field)
        ? null
        : value;

    const { error } = await supabase
      .from("campaigns")
      .update({ [field]: cleanValue })
      .eq("id", id);

    if (error) {
      console.error(error);
      alert(error.message || "Could not update campaign.");
      return;
    }

    loadData();
  }

  async function deleteCampaign(id) {
    if (!canManageRules) return;
    if (!window.confirm("Delete this campaign?")) return;

    const { error } = await supabase.from("campaigns").delete().eq("id", id);

    if (error) {
      console.error(error);
      alert(error.message || "Could not delete campaign.");
      return;
    }

    loadData();
  }

  async function createDpdRule() {
    if (!canManageRules) return;

    if (!newDpdRule.rule_name) {
      alert("Rule name is required.");
      return;
    }

    const { error } = await supabase.from("dpd_rules").insert([newDpdRule]);

    if (error) {
      console.error(error);
      alert(error.message || "Could not create DPD rule.");
      return;
    }

    setNewDpdRule(blankDpdRule);
    loadData();
  }

  async function updateDpdRule(id, field, value) {
    if (!canManageRules) return;

    const { error } = await supabase
      .from("dpd_rules")
      .update({ [field]: value })
      .eq("id", id);

    if (error) {
      console.error(error);
      alert(error.message || "Could not update DPD rule.");
      return;
    }

    loadData();
  }

  async function deleteDpdRule(id) {
    if (!canManageRules) return;
    if (!window.confirm("Delete this DPD rule?")) return;

    const { error } = await supabase.from("dpd_rules").delete().eq("id", id);

    if (error) {
      console.error(error);
      alert(error.message || "Could not delete DPD rule.");
      return;
    }

    loadData();
  }

  async function createSettlementRule() {
    if (!canManageRules) return;

    if (!newSettlementRule.rule_name) {
      alert("Rule name is required.");
      return;
    }

    const payload = {
      ...newSettlementRule,
      eligible_pay_frequency: newSettlementRule.eligible_pay_frequency || null,
      eligible_risk_status: newSettlementRule.eligible_risk_status || null
    };

    const { error } = await supabase
      .from("settlement_rules")
      .insert([payload]);

    if (error) {
      console.error(error);
      alert(error.message || "Could not create settlement rule.");
      return;
    }

    setNewSettlementRule(blankSettlementRule);
    loadData();
  }

  async function updateSettlementRule(id, field, value) {
    if (!canManageRules) return;

    const cleanValue =
      value === "" &&
      ["eligible_pay_frequency", "eligible_risk_status"].includes(field)
        ? null
        : value;

    const { error } = await supabase
      .from("settlement_rules")
      .update({ [field]: cleanValue })
      .eq("id", id);

    if (error) {
      console.error(error);
      alert(error.message || "Could not update settlement rule.");
      return;
    }

    loadData();
  }

  async function deleteSettlementRule(id) {
    if (!canManageRules) return;
    if (!window.confirm("Delete this settlement rule?")) return;

    const { error } = await supabase
      .from("settlement_rules")
      .delete()
      .eq("id", id);

    if (error) {
      console.error(error);
      alert(error.message || "Could not delete settlement rule.");
      return;
    }

    loadData();
  }

  return (
    <div style={styles.page}>
      <div style={styles.container}>
        <div style={styles.adminHero}>
          <div style={styles.adminLogoIcon}>
            <ShieldCheck size={36} color="white" />
          </div>

          <div>
            <h1 style={styles.title}>
              SMARTREPAY Admin Dashboard
            </h1>

            <p style={styles.subtitle}>
              Logged in as {currentUser?.full_name || "User"} — {" "}
              <strong>{currentUser?.role || "unknown"}</strong>
            </p>
          </div>
        </div>

        <div style={styles.tabs}>
          <TabButton active={tab === "dashboard"} onClick={() => setTab("dashboard")}>
            Dashboard
          </TabButton>

          {canManageUsers && (
            <TabButton active={tab === "users"} onClick={() => setTab("users")}>
              Users
            </TabButton>
          )}

          {canViewRules && (
            <>
              <TabButton active={tab === "campaigns"} onClick={() => setTab("campaigns")}>
                Campaigns
              </TabButton>

              <TabButton active={tab === "rules"} onClick={() => setTab("rules")}>
                Rules
              </TabButton>
            </>
          )}
        </div>

        {tab === "dashboard" && (
          <>
            <div style={styles.card}>
              <h2 style={{ textAlign: "center", marginTop: 0 }}>Filters</h2>

              <div style={styles.filtersGrid}>
                <Field label="From Date">
                  <input
                    type="date"
                    style={styles.input}
                    value={fromDate}
                    onChange={(e) => setFromDate(e.target.value)}
                  />
                </Field>

                <Field label="To Date">
                  <input
                    type="date"
                    style={styles.input}
                    value={toDate}
                    onChange={(e) => setToDate(e.target.value)}
                  />
                </Field>

                {!isAgent && (
                  <Field label="Agent">
                    <input
                      style={styles.input}
                      placeholder="Agent code"
                      value={agentFilter}
                      onChange={(e) => setAgentFilter(e.target.value)}
                    />
                  </Field>
                )}

                <Field label="Campaign">
                  <input
                    style={styles.input}
                    placeholder="Campaign"
                    value={campaignFilter}
                    onChange={(e) => setCampaignFilter(e.target.value)}
                  />
                </Field>
              </div>

              <label style={styles.label}>DPD Categories</label>

              <div style={styles.pillsRow}>
                {["0-15", "16-29", "30-59", "60-89", "90-364", "365+"].map(
                  (item) => (
                    <button
                      key={item}
                      style={{
                        ...styles.pill,
                        ...(dpdFilters.includes(item) ? styles.activePill : {})
                      }}
                      onClick={() => toggleDpd(item)}
                    >
                      {item}
                    </button>
                  )
                )}
              </div>

              <div style={styles.buttonRow}>
                <button style={styles.button} onClick={loadData}>
                  Refresh Dashboard
                </button>

                <button style={styles.secondaryButton} onClick={clearFilters}>
                  Clear Filters
                </button>

                <button style={styles.button} onClick={downloadPDF}>
                  Download PDF Report
                </button>

                <button style={styles.secondaryButton} onClick={downloadExcel}>
                  Download Excel Report
                </button>
              </div>
            </div>

            <div style={styles.metricsGrid}>
              {isAgent && (
                <Metric title="Your Agent Code" value={currentUser?.agent_code} />
              )}

              <Metric title="Total Link Visits" value={totalVisits} />
              <Metric title="Accepted Arrangements" value={acceptedCount} />
              <Metric title="Not Accepted" value={notAccepted} />
              <Metric title="Conversion Rate" value={`${conversionRate}%`} />
              <Metric title="Total Amount Created" value={money(totalAmount)} />
            </div>

            <p style={styles.helperText}>
              Tip: Click any chart segment or bar to view the customer/visitor list below.
            </p>

            <div style={styles.chartsGrid}>
              <ChartCard title="Accepted vs Not Accepted">
                <ResponsiveContainer width="100%" height={300}>
                  <PieChart>
                    <Pie
                      data={acceptedVsNotAcceptedData}
                      dataKey="value"
                      nameKey="name"
                      outerRadius={100}
                      label
                      onClick={handleAcceptedPieClick}
                      cursor="pointer"
                    >
                      {acceptedVsNotAcceptedData.map((entry, index) => (
                        <Cell key={entry.name} fill={COLORS[index % COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              </ChartCard>

              <ChartCard title="Payment Methods">
                <ResponsiveContainer width="100%" height={300}>
                  <PieChart>
                    <Pie
                      data={paymentMethodData}
                      dataKey="value"
                      nameKey="name"
                      outerRadius={100}
                      label
                      onClick={(data) => {
                        const method = data?.name;
                        if (!method) return;

                        const rows = filteredArrangements
                          .filter((item) => (item.payment_method || "Unknown") === method)
                          .map(formatArrangementRow);

                        setDrilldownTitle(`Payment Method: ${method}`);
                        setDrilldownRows(rows);
                      }}
                      cursor="pointer"
                    >
                      {paymentMethodData.map((entry, index) => (
                        <Cell key={entry.name} fill={COLORS[index % COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              </ChartCard>

              {!isAgent && (
                <>
                  <ChartCard title="Agent Performance">
                    <ResponsiveContainer width="100%" height={300}>
                      <BarChart data={agentData} onClick={handleAgentClick}>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis dataKey="name" />
                        <YAxis />
                        <Tooltip formatter={(value) => money(value)} />
                        <Bar dataKey="value" fill="#006b3f" cursor="pointer" />
                      </BarChart>
                    </ResponsiveContainer>
                  </ChartCard>

                  <ChartCard title="Campaign Performance">
                    <ResponsiveContainer width="100%" height={300}>
                      <BarChart data={campaignData} onClick={handleCampaignClick}>
                        <CartesianGrid strokeDasharray="3 3" />
                        <XAxis dataKey="name" />
                        <YAxis />
                        <Tooltip formatter={(value) => money(value)} />
                        <Bar dataKey="value" fill="#0ea5e9" cursor="pointer" />
                      </BarChart>
                    </ResponsiveContainer>
                  </ChartCard>
                </>
              )}
            </div>

            {drilldownTitle && (
              <div style={styles.card}>
                <div style={styles.drilldownHeader}>
                  <h2>{drilldownTitle}</h2>

                  <button
                    style={styles.secondaryButton}
                    onClick={() => {
                      setDrilldownTitle("");
                      setDrilldownRows([]);
                    }}
                  >
                    Clear Selection
                  </button>
                </div>

                <DrilldownTable rows={drilldownRows} />
              </div>
            )}

            <div style={styles.card}>
              <h2>
                {isAgent ? "Your Accepted Arrangements" : "Accepted Arrangements"}
              </h2>

              <ArrangementTable rows={filteredArrangements} />
            </div>
          </>
        )}

        {canManageUsers && tab === "users" && (
          <>
            <div style={styles.card}>
              <h2>Create User</h2>

              <div style={styles.filtersGrid}>
                <Field label="Full Name">
                  <input
                    style={styles.input}
                    value={newUser.full_name}
                    onChange={(e) =>
                      setNewUser({ ...newUser, full_name: e.target.value })
                    }
                    placeholder="Collections Manager"
                  />
                </Field>

                <Field label="Email">
                  <input
                    style={styles.input}
                    value={newUser.email}
                    onChange={(e) =>
                      setNewUser({ ...newUser, email: e.target.value })
                    }
                    placeholder="manager@test.com"
                  />
                </Field>

                <Field label="Role">
                  <select
                    style={styles.input}
                    value={newUser.role}
                    onChange={(e) =>
                      setNewUser({ ...newUser, role: e.target.value })
                    }
                  >
                    <option value="admin">Admin</option>
                    <option value="manager">Collections Manager</option>
                    <option value="agent">Agent</option>
                    <option value="qa">QA / Read Only</option>
                  </select>
                </Field>

                <Field label="Agent Code">
                  <input
                    style={styles.input}
                    value={newUser.agent_code}
                    onChange={(e) =>
                      setNewUser({
                        ...newUser,
                        agent_code: e.target.value
                          .trim()
                          .toLowerCase()
                          .replaceAll(" ", "_")
                      })
                    }
                    placeholder="maggie"
                  />
                </Field>
              </div>

              <label style={styles.checkboxLine}>
                <input
                  type="checkbox"
                  checked={newUser.is_active}
                  onChange={(e) =>
                    setNewUser({ ...newUser, is_active: e.target.checked })
                  }
                />
                Active User
              </label>

              <div style={styles.buttonRow}>
                <button style={styles.button} onClick={createUser}>
                  Create User
                </button>
              </div>
            </div>

            <div style={styles.card}>
              <h2>User Management</h2>

              <div style={styles.tableWrapper}>
                <table style={styles.table}>
                  <thead>
                    <tr>
                      <th style={styles.th}>Name</th>
                      <th style={styles.th}>Email</th>
                      <th style={styles.th}>Role</th>
                      <th style={styles.th}>Agent Code</th>
                      <th style={styles.th}>Active</th>
                      <th style={styles.th}>Actions</th>
                    </tr>
                  </thead>

                  <tbody>
                    {users.map((user) => (
                      <tr key={user.id}>
                        <td style={styles.td}>
                          <input
                            style={styles.tableInput}
                            value={user.full_name || ""}
                            onChange={(e) =>
                              updateUser(user.id, "full_name", e.target.value)
                            }
                          />
                        </td>

                        <td style={styles.td}>{user.email}</td>

                        <td style={styles.td}>
                          <select
                            style={styles.tableInput}
                            value={user.role || "agent"}
                            onChange={(e) =>
                              updateUser(user.id, "role", e.target.value)
                            }
                          >
                            <option value="admin">Admin</option>
                            <option value="manager">Collections Manager</option>
                            <option value="agent">Agent</option>
                            <option value="qa">QA / Read Only</option>
                          </select>
                        </td>

                        <td style={styles.td}>
                          <input
                            style={styles.tableInput}
                            value={user.agent_code || ""}
                            onChange={(e) =>
                              updateUser(
                                user.id,
                                "agent_code",
                                e.target.value
                                  .trim()
                                  .toLowerCase()
                                  .replaceAll(" ", "_")
                              )
                            }
                          />
                        </td>

                        <td style={styles.td}>
                          <input
                            type="checkbox"
                            checked={Boolean(user.is_active)}
                            onChange={(e) =>
                              updateUser(user.id, "is_active", e.target.checked)
                            }
                          />
                        </td>

                        <td style={styles.td}>
                          {isAdmin ? (
                            <button
                              style={styles.deleteButton}
                              onClick={() => deleteUser(user.id)}
                            >
                              Delete
                            </button>
                          ) : (
                            <span style={{ color: "#64748b" }}>Admin only</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}

        {canViewRules && tab === "campaigns" && (
          <div style={styles.card}>
            <h2>Campaign Manager</h2>

            {canManageRules && (
              <>
                <h3>Create Campaign</h3>

                <CampaignForm value={newCampaign} onChange={setNewCampaign} />

                <div style={styles.buttonRow}>
                  <button style={styles.button} onClick={createCampaign}>
                    Add Campaign
                  </button>
                </div>
              </>
            )}

            <h3>Existing Campaigns</h3>

            <div style={styles.cardGrid}>
              {campaigns.map((campaign) => (
                <div key={campaign.id} style={styles.recordCard}>
                  <h3>{campaign.campaign_name}</h3>
                  <p><strong>Code:</strong> {campaign.campaign_code}</p>
                  <p><strong>Start Date:</strong> {campaign.start_date || "No start date"}</p>
                  <p><strong>End Date:</strong> {campaign.end_date || "No end date"}</p>
                  <p><strong>Active:</strong> {campaign.is_active ? "Yes" : "No"}</p>
                  <p><strong>Discount on Balance:</strong> {campaign.discount_percent || 0}%</p>
                  <p><strong>NSF Waiver:</strong> {campaign.waive_nsf_fee_type || "none"} {campaign.waive_nsf_fee_type === "percentage" ? `${campaign.waive_nsf_fee_value || 0}%` : ""}</p>
                  <p><strong>Principal Only:</strong> {campaign.charge_principal_only ? "Yes" : "No"}</p>
                  <p><strong>Max Payments:</strong> {campaign.max_payments || "Uses DPD Rule"}</p>
                  <p><strong>DPD:</strong> {campaign.min_dpd || 0} - {campaign.max_dpd || 9999}</p>
                  <p><strong>Balance:</strong> {money(campaign.min_balance || 0)} - {money(campaign.max_balance || 999999)}</p>
                  <p><strong>Link:</strong> {`${window.location.origin}/?agent=maggie&campaign=${campaign.campaign_code}`}</p>

                  {canManageRules && (
                    <>
                      <CampaignInlineEditor
                        campaign={campaign}
                        updateCampaign={updateCampaign}
                      />

                      <button
                        style={styles.deleteButton}
                        onClick={() => deleteCampaign(campaign.id)}
                      >
                        Delete Campaign
                      </button>
                    </>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {canViewRules && tab === "rules" && (
          <>
            <div style={styles.card}>
              <h2>DPD Rules</h2>

              {canManageRules && (
                <>
                  <div style={styles.filtersGrid}>
                    <Field label="Rule Name">
                      <input
                        style={styles.input}
                        value={newDpdRule.rule_name}
                        onChange={(e) =>
                          setNewDpdRule({
                            ...newDpdRule,
                            rule_name: e.target.value
                          })
                        }
                      />
                    </Field>

                    <Field label="Min DPD">
                      <input
                        style={styles.input}
                        type="number"
                        value={newDpdRule.min_dpd}
                        onChange={(e) =>
                          setNewDpdRule({
                            ...newDpdRule,
                            min_dpd: Number(e.target.value)
                          })
                        }
                      />
                    </Field>

                    <Field label="Max DPD">
                      <input
                        style={styles.input}
                        type="number"
                        value={newDpdRule.max_dpd}
                        onChange={(e) =>
                          setNewDpdRule({
                            ...newDpdRule,
                            max_dpd: Number(e.target.value)
                          })
                        }
                      />
                    </Field>

                    <Field label="Max Payments">
                      <input
                        style={styles.input}
                        type="number"
                        value={newDpdRule.max_payments}
                        onChange={(e) =>
                          setNewDpdRule({
                            ...newDpdRule,
                            max_payments: Number(e.target.value)
                          })
                        }
                      />
                    </Field>
                  </div>

                  <button style={styles.button} onClick={createDpdRule}>
                    Add DPD Rule
                  </button>
                </>
              )}

              <div style={styles.cardGrid}>
                {dpdRules.map((rule) => (
                  <div key={rule.id} style={styles.recordCard}>
                    <h3>{rule.rule_name}</h3>
                    <p><strong>DPD:</strong> {rule.min_dpd} - {rule.max_dpd}</p>
                    <p><strong>Max Payments:</strong> {rule.max_payments}</p>
                    <p><strong>Active:</strong> {rule.is_active ? "Yes" : "No"}</p>

                    {canManageRules && (
                      <>
                        <Field label="Max Payments">
                          <input
                            style={styles.input}
                            type="number"
                            value={rule.max_payments || 0}
                            onChange={(e) =>
                              updateDpdRule(
                                rule.id,
                                "max_payments",
                                Number(e.target.value)
                              )
                            }
                          />
                        </Field>

                        <button
                          style={styles.deleteButton}
                          onClick={() => deleteDpdRule(rule.id)}
                        >
                          Delete Rule
                        </button>
                      </>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div style={styles.card}>
              <h2>Settlement Rules</h2>

              {canManageRules && (
                <>
                  <SettlementRuleForm
                    value={newSettlementRule}
                    onChange={setNewSettlementRule}
                  />

                  <button style={styles.button} onClick={createSettlementRule}>
                    Add Settlement Rule
                  </button>
                </>
              )}

              <div style={styles.cardGrid}>
                {settlementRules.map((rule) => (
                  <div key={rule.id} style={styles.recordCard}>
                    <h3>{rule.rule_name}</h3>
                    <p><strong>Type:</strong> {rule.settlement_type}</p>
                    <p><strong>DPD:</strong> {rule.min_dpd} - {rule.max_dpd || 9999}</p>
                    <p><strong>Discount:</strong> {rule.discount_percent || 0}%</p>
                    <p><strong>NSF Waiver:</strong> {rule.waive_nsf_fee_type || "none"}</p>
                    <p><strong>Principal Only:</strong> {rule.charge_principal_only ? "Yes" : "No"}</p>
                    <p><strong>Active:</strong> {rule.is_active ? "Yes" : "No"}</p>

                    {canManageRules && (
                      <>
                        <SettlementRuleInlineEditor
                          rule={rule}
                          updateSettlementRule={updateSettlementRule}
                        />

                        <button
                          style={styles.deleteButton}
                          onClick={() => deleteSettlementRule(rule.id)}
                        >
                          Delete Settlement Rule
                        </button>
                      </>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function TabButton({ active, onClick, children }) {
  return (
    <button
      style={{
        ...styles.tabButton,
        ...(active ? styles.activeTab : {})
      }}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

function Metric({ title, value }) {
  return (
    <div style={styles.metricCard}>
      <div style={styles.metricLabel}>{title}</div>
      <div style={styles.metricValue}>{value}</div>
    </div>
  );
}

function ChartCard({ title, children }) {
  return (
    <div style={styles.card}>
      <h3 style={styles.chartTitle}>{title}</h3>
      {children}
    </div>
  );
}

function Field({ label, children }) {
  return (
    <div>
      <label style={styles.label}>{label}</label>
      {children}
    </div>
  );
}

function CampaignForm({ value, onChange }) {
  return (
    <>
      <div style={styles.filtersGrid}>
        <Field label="Campaign Code">
          <input
            style={styles.input}
            value={value.campaign_code}
            onChange={(e) =>
              onChange({
                ...value,
                campaign_code: e.target.value
                  .trim()
                  .toLowerCase()
                  .replaceAll(" ", "_")
              })
            }
          />
        </Field>

        <Field label="Campaign Name">
          <input
            style={styles.input}
            value={value.campaign_name}
            onChange={(e) => onChange({ ...value, campaign_name: e.target.value })}
          />
        </Field>

        <Field label="Start Date">
          <input
            style={styles.input}
            type="date"
            value={value.start_date || ""}
            onChange={(e) => onChange({ ...value, start_date: e.target.value })}
          />
        </Field>

        <Field label="End Date">
          <input
            style={styles.input}
            type="date"
            value={value.end_date || ""}
            onChange={(e) => onChange({ ...value, end_date: e.target.value })}
          />
        </Field>

        <Field label="Discount on Total Balance (%)">
          <input
            style={styles.input}
            type="number"
            value={value.discount_percent}
            onChange={(e) =>
              onChange({ ...value, discount_percent: Number(e.target.value) })
            }
          />
        </Field>

        <Field label="NSF Fee Waiver Type">
          <select
            style={styles.input}
            value={value.waive_nsf_fee_type}
            onChange={(e) =>
              onChange({ ...value, waive_nsf_fee_type: e.target.value })
            }
          >
            <option value="none">None</option>
            <option value="full">Full</option>
            <option value="percentage">Percentage</option>
          </select>
        </Field>

        <Field label="NSF Waiver Percentage">
          <input
            style={styles.input}
            type="number"
            value={value.waive_nsf_fee_value}
            onChange={(e) =>
              onChange({ ...value, waive_nsf_fee_value: Number(e.target.value) })
            }
          />
        </Field>

        <Field label="Max Payments Allowed">
          <input
            style={styles.input}
            type="number"
            value={value.max_payments || ""}
            onChange={(e) =>
              onChange({
                ...value,
                max_payments: e.target.value === "" ? "" : Number(e.target.value)
              })
            }
            placeholder="Leave blank to use DPD rule"
          />
        </Field>

        <Field label="Min DPD">
          <input
            style={styles.input}
            type="number"
            value={value.min_dpd}
            onChange={(e) => onChange({ ...value, min_dpd: Number(e.target.value) })}
          />
        </Field>

        <Field label="Max DPD">
          <input
            style={styles.input}
            type="number"
            value={value.max_dpd}
            onChange={(e) => onChange({ ...value, max_dpd: Number(e.target.value) })}
          />
        </Field>

        <Field label="Eligible Pay Frequency">
          <select
            style={styles.input}
            value={value.eligible_pay_frequency || ""}
            onChange={(e) =>
              onChange({ ...value, eligible_pay_frequency: e.target.value })
            }
          >
            <option value="">Any</option>
            <option value="weekly">Weekly</option>
            <option value="biweekly">Biweekly</option>
            <option value="semimonthly">Semi-Monthly</option>
            <option value="monthly">Monthly</option>
          </select>
        </Field>
      </div>

      <Field label="Banner Message">
        <textarea
          style={styles.textarea}
          value={value.banner_message}
          onChange={(e) => onChange({ ...value, banner_message: e.target.value })}
        />
      </Field>

      <label style={styles.checkboxLine}>
        <input
          type="checkbox"
          checked={value.charge_principal_only}
          onChange={(e) =>
            onChange({ ...value, charge_principal_only: e.target.checked })
          }
        />
        Charge Principal Only
      </label>

      <label style={styles.checkboxLine}>
        <input
          type="checkbox"
          checked={value.is_active}
          onChange={(e) => onChange({ ...value, is_active: e.target.checked })}
        />
        Active Campaign
      </label>
    </>
  );
}

function CampaignInlineEditor({ campaign, updateCampaign }) {
  return (
    <div style={styles.editBox}>
      <Field label="Start Date">
        <input
          style={styles.input}
          type="date"
          value={campaign.start_date || ""}
          onChange={(e) => updateCampaign(campaign.id, "start_date", e.target.value)}
        />
      </Field>

      <Field label="End Date">
        <input
          style={styles.input}
          type="date"
          value={campaign.end_date || ""}
          onChange={(e) => updateCampaign(campaign.id, "end_date", e.target.value)}
        />
      </Field>

      <Field label="Discount on Balance %">
        <input
          style={styles.input}
          type="number"
          value={campaign.discount_percent || 0}
          onChange={(e) =>
            updateCampaign(campaign.id, "discount_percent", Number(e.target.value))
          }
        />
      </Field>

      <Field label="Max Payments Allowed">
        <input
          style={styles.input}
          type="number"
          value={campaign.max_payments || ""}
          onChange={(e) =>
            updateCampaign(
              campaign.id,
              "max_payments",
              e.target.value === "" ? null : Number(e.target.value)
            )
          }
          placeholder="Leave blank to use DPD rule"
        />
      </Field>

      <Field label="Active">
        <select
          style={styles.input}
          value={campaign.is_active ? "true" : "false"}
          onChange={(e) =>
            updateCampaign(campaign.id, "is_active", e.target.value === "true")
          }
        >
          <option value="true">Active</option>
          <option value="false">Inactive</option>
        </select>
      </Field>
    </div>
  );
}

function SettlementRuleForm({ value, onChange }) {
  return (
    <div style={styles.filtersGrid}>
      <Field label="Rule Name">
        <input
          style={styles.input}
          value={value.rule_name}
          onChange={(e) => onChange({ ...value, rule_name: e.target.value })}
        />
      </Field>

      <Field label="Settlement Type">
        <select
          style={styles.input}
          value={value.settlement_type}
          onChange={(e) =>
            onChange({ ...value, settlement_type: e.target.value })
          }
        >
          <option value="principal_plus_finance_fee">Principal + Finance Fee</option>
          <option value="percentage_discount">Percentage Discount</option>
        </select>
      </Field>

      <Field label="Min DPD">
        <input
          style={styles.input}
          type="number"
          value={value.min_dpd}
          onChange={(e) => onChange({ ...value, min_dpd: Number(e.target.value) })}
        />
      </Field>

      <Field label="Max DPD">
        <input
          style={styles.input}
          type="number"
          value={value.max_dpd}
          onChange={(e) => onChange({ ...value, max_dpd: Number(e.target.value) })}
        />
      </Field>

      <Field label="Discount on Balance %">
        <input
          style={styles.input}
          type="number"
          value={value.discount_percent}
          onChange={(e) =>
            onChange({ ...value, discount_percent: Number(e.target.value) })
          }
        />
      </Field>

      <Field label="NSF Waiver Type">
        <select
          style={styles.input}
          value={value.waive_nsf_fee_type}
          onChange={(e) =>
            onChange({ ...value, waive_nsf_fee_type: e.target.value })
          }
        >
          <option value="none">None</option>
          <option value="full">Full</option>
          <option value="percentage">Percentage</option>
        </select>
      </Field>
    </div>
  );
}

function SettlementRuleInlineEditor({ rule, updateSettlementRule }) {
  return (
    <div style={styles.editBox}>
      <Field label="Discount on Balance %">
        <input
          style={styles.input}
          type="number"
          value={rule.discount_percent || 0}
          onChange={(e) =>
            updateSettlementRule(
              rule.id,
              "discount_percent",
              Number(e.target.value)
            )
          }
        />
      </Field>

      <Field label="Active">
        <select
          style={styles.input}
          value={rule.is_active ? "true" : "false"}
          onChange={(e) =>
            updateSettlementRule(rule.id, "is_active", e.target.value === "true")
          }
        >
          <option value="true">Active</option>
          <option value="false">Inactive</option>
        </select>
      </Field>
    </div>
  );
}

function ArrangementTable({ rows }) {
  return (
    <div style={styles.tableWrapper}>
      <table style={styles.table}>
        <thead>
          <tr>
            <th style={styles.th}>Customer</th>
            <th style={styles.th}>Email</th>
            <th style={styles.th}>DPD</th>
            <th style={styles.th}>Type</th>
            <th style={styles.th}>Method</th>
            <th style={styles.th}>Payments</th>
            <th style={styles.th}>Amount</th>
            <th style={styles.th}>Agent</th>
            <th style={styles.th}>Campaign</th>
            <th style={styles.th}>Status</th>
          </tr>
        </thead>

        <tbody>
          {rows.map((item) => (
            <tr key={item.id}>
              <td style={styles.td}>{item.customer_accounts?.full_name || "N/A"}</td>
              <td style={styles.td}>{item.customer_accounts?.email || ""}</td>
              <td style={styles.td}>{item.customer_accounts?.days_past_due || ""}</td>
              <td style={styles.td}>{item.arrangement_type || ""}</td>
              <td style={styles.td}>{item.payment_method || ""}</td>
              <td style={styles.td}>{item.number_of_payments || ""}</td>
              <td style={styles.td}>{money(item.total_amount)}</td>
              <td style={styles.td}>{item.agent_code || ""}</td>
              <td style={styles.td}>{item.campaign_code || ""}</td>
              <td style={styles.td}>{item.status || ""}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function DrilldownTable({ rows }) {
  if (rows.length === 0) {
    return <p>No records found for this selection.</p>;
  }

  return (
    <div style={styles.tableWrapper}>
      <table style={styles.table}>
        <thead>
          <tr>
            <th style={styles.th}>Customer / Visitor</th>
            <th style={styles.th}>Email</th>
            <th style={styles.th}>DPD</th>
            <th style={styles.th}>Type</th>
            <th style={styles.th}>Method</th>
            <th style={styles.th}>Payments</th>
            <th style={styles.th}>Amount</th>
            <th style={styles.th}>Agent</th>
            <th style={styles.th}>Campaign</th>
            <th style={styles.th}>Status</th>
            <th style={styles.th}>Created</th>
          </tr>
        </thead>

        <tbody>
          {rows.map((item, index) => (
            <tr key={`${item.email}-${item.created}-${index}`}>
              <td style={styles.td}>{item.customer}</td>
              <td style={styles.td}>{item.email}</td>
              <td style={styles.td}>{item.dpd}</td>
              <td style={styles.td}>{item.arrangementType}</td>
              <td style={styles.td}>{item.paymentMethod}</td>
              <td style={styles.td}>{item.payments}</td>
              <td style={styles.td}>{item.amount}</td>
              <td style={styles.td}>{item.agent}</td>
              <td style={styles.td}>{item.campaign}</td>
              <td style={styles.td}>{item.status}</td>
              <td style={styles.td}>{item.created}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const styles = {
  page: {
    minHeight: "100vh",
    background: "#f4f7f5",
    padding: 32,
    fontFamily: "Arial"
  },
  container: {
    maxWidth: 1400,
    margin: "0 auto"
  },
  title: {
    color: "#006b3f",
    marginBottom: 6,
    textAlign: "center",
    fontSize: 48
  },
  subtitle: {
    color: "#64748b",
    marginBottom: 28,
    textAlign: "center"
  },
  tabs: {
    display: "flex",
    justifyContent: "center",
    gap: 12,
    marginBottom: 24,
    flexWrap: "wrap"
  },
  tabButton: {
    padding: "12px 22px",
    borderRadius: 999,
    border: "1px solid #d1d5db",
    background: "#fff",
    cursor: "pointer",
    fontWeight: "bold"
  },
  activeTab: {
    background: "#006b3f",
    color: "#fff"
  },
  card: {
    background: "#fff",
    borderRadius: 20,
    padding: 32,
    marginBottom: 24,
    boxShadow: "0 2px 10px rgba(0,0,0,0.08)"
  },
  metricsGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit,minmax(220px,1fr))",
    gap: 20,
    marginBottom: 24
  },
  metricCard: {
    background: "#fff",
    padding: 24,
    borderRadius: 18,
    boxShadow: "0 2px 8px rgba(0,0,0,0.08)",
    textAlign: "center"
  },
  metricLabel: {
    fontSize: 14,
    color: "#64748b",
    marginBottom: 10
  },
  metricValue: {
    fontSize: 30,
    fontWeight: "bold",
    color: "#006b3f"
  },
  chartsGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit,minmax(450px,1fr))",
    gap: 24,
    marginBottom: 24
  },
  chartTitle: {
    textAlign: "center",
    marginTop: 0
  },
  helperText: {
    textAlign: "center",
    color: "#64748b",
    marginBottom: 16,
    fontWeight: "bold"
  },
  filtersGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit,minmax(240px,1fr))",
    gap: 24,
    marginTop: 20,
    marginBottom: 24,
    alignItems: "end"
  },
  cardGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit,minmax(310px,1fr))",
    gap: 20,
    marginTop: 20
  },
  recordCard: {
    border: "1px solid #e5e7eb",
    borderRadius: 18,
    padding: 20,
    background: "#f8fafc",
    wordBreak: "break-word"
  },
  editBox: {
    marginTop: 16,
    padding: 16,
    borderRadius: 14,
    background: "#fff",
    border: "1px solid #e5e7eb"
  },
  label: {
    fontSize: 13,
    fontWeight: "bold",
    marginBottom: 8,
    display: "block"
  },
  input: {
    width: "100%",
    padding: 14,
    borderRadius: 12,
    border: "1px solid #d1d5db",
    fontSize: 14,
    boxSizing: "border-box"
  },
  textarea: {
    width: "100%",
    minHeight: 90,
    padding: 14,
    borderRadius: 12,
    border: "1px solid #d1d5db",
    fontSize: 14,
    boxSizing: "border-box"
  },
  tableInput: {
    width: "100%",
    padding: 10,
    borderRadius: 10,
    border: "1px solid #d1d5db",
    fontSize: 13,
    boxSizing: "border-box"
  },
  checkboxLine: {
    display: "flex",
    gap: 10,
    alignItems: "center",
    fontWeight: "bold",
    marginBottom: 12
  },
  buttonRow: {
    display: "flex",
    flexWrap: "wrap",
    gap: 14,
    marginTop: 24
  },
  button: {
    padding: "12px 20px",
    background: "#006b3f",
    color: "#fff",
    border: "none",
    borderRadius: 12,
    cursor: "pointer",
    fontWeight: "bold"
  },
  secondaryButton: {
    padding: "12px 20px",
    background: "#e2e8f0",
    color: "#111827",
    border: "none",
    borderRadius: 12,
    cursor: "pointer",
    fontWeight: "bold"
  },
  deleteButton: {
    marginTop: 12,
    padding: "10px 16px",
    background: "#fee2e2",
    color: "#991b1b",
    border: "none",
    borderRadius: 12,
    cursor: "pointer",
    fontWeight: "bold"
  },
  pillsRow: {
    display: "flex",
    flexWrap: "wrap",
    gap: 12,
    marginTop: 12,
    marginBottom: 10
  },
  pill: {
    padding: "9px 16px",
    borderRadius: 30,
    border: "1px solid #d1d5db",
    background: "#fff",
    cursor: "pointer",
    fontWeight: "bold"
  },
  activePill: {
    background: "#006b3f",
    color: "#fff"
  },
  drilldownHeader: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 12,
    flexWrap: "wrap"
  },
  tableWrapper: {
    overflowX: "auto"
  },
  table: {
    width: "100%",
    borderCollapse: "collapse"
  },
  th: {
    background: "#006b3f",
    color: "#fff",
    padding: 12,
    textAlign: "left",
    fontSize: 13
  },
  td: {
    padding: 12,
    borderBottom: "1px solid #e5e7eb",
    fontSize: 13
  },
  adminHero: {
  display: "flex",
  justifyContent: "center",
  alignItems: "center",
  gap: 18,
  marginBottom: 26,
  textAlign: "left",
  flexWrap: "wrap"
},

adminLogoIcon: {
  width: 72,
  height: 72,
  borderRadius: 22,
  background: "linear-gradient(135deg,#006b3f,#0ea55f)",
  display: "flex",
  alignItems: "center",
  justifyContent: "center",
  boxShadow: "0 16px 32px rgba(0,107,63,0.3)"
},
};