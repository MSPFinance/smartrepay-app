export function getPaymentOptions(customer) {
  const { daysPastDue, balance, riskStatus, achStatus } = customer;

  if (riskStatus === "high") {
    return {
      status: "manual_review",
      maxPayments: 0,
      methods: [],
      message: "Manual review required",
      settlementEligible: false
    };
  }

  const methods =
    achStatus === "fatal_return"
      ? ["Debit Card", "EMT"]
      : ["Debit Card", "ACH", "EMT"];

  if (daysPastDue >= 365) {
    return {
      status: "settlement",
      maxPayments: 1,
      methods,
      message: "Customer is eligible for a settlement offer",
      settlementEligible: true
    };
  }

  let maxPayments = 1;

  if (balance > 1000) {
    maxPayments = 4;
  } else if (daysPastDue >= 30) {
    maxPayments = 3;
  } else if (daysPastDue >= 16) {
    maxPayments = 2;
  } else if (daysPastDue >= 1) {
    maxPayments = 3;
  }

  return {
    status: "eligible",
    maxPayments,
    methods,
    message: "Customer is eligible for payment options",
    settlementEligible: false
  };
}