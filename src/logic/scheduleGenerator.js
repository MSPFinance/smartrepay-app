export function generatePaymentSchedule(balance, numberOfPayments, startDate, frequency) {
  const schedule = [];
  const paymentAmount = Number((balance / numberOfPayments).toFixed(2));
  let currentDate = new Date(startDate);

  for (let i = 1; i <= numberOfPayments; i++) {
    schedule.push({
      paymentNumber: i,
      paymentDate: currentDate.toISOString().split("T")[0],
      amount: paymentAmount
    });

    if (frequency === "weekly") {
      currentDate.setDate(currentDate.getDate() + 7);
    } else if (frequency === "biweekly") {
      currentDate.setDate(currentDate.getDate() + 14);
    } else if (frequency === "semimonthly") {
      currentDate.setDate(currentDate.getDate() + 15);
    } else if (frequency === "monthly") {
      currentDate.setMonth(currentDate.getMonth() + 1);
    }
  }

  return schedule;
}