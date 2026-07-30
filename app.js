const API_URL = "http://127.0.0.1:5000/api/transactions";

let transactions = [];
let chart = null;

const todayStr = new Date().toISOString().split("T")[0];
document.getElementById("date").value = todayStr;

// get list from python side (with search + filter)
async function loadTransactions() {
  const search = document.getElementById("search-input").value;
  const type = document.getElementById("filter-type").value;

  const query = new URLSearchParams({ search: search, type: type });

  try {
    const res = await fetch(API_URL + "?" + query.toString());
    if (!res.ok) throw new Error("bad response");

    transactions = await res.json();
    localStorage.setItem("khata_cache", JSON.stringify(transactions));
  } catch (err) {
    console.warn("server not reachable, using old saved data", err);
    const cached = localStorage.getItem("khata_cache");
    transactions = cached ? JSON.parse(cached) : [];
  }

  updateUI();
}

function money(n) {
  return "Rs " + n.toLocaleString("en-IN");
}

function updateUI() {
  let income = 0;
  let expense = 0;
  const categoryTotals = {};

  transactions.forEach(function (t) {
    if (t.type === "income") {
      income += t.amount;
    } else {
      expense += t.amount;
      categoryTotals[t.category] = (categoryTotals[t.category] || 0) + t.amount;
    }
  });

  document.getElementById("total-income").textContent = money(income);
  document.getElementById("total-expense").textContent = money(expense);
  document.getElementById("net-balance").textContent = money(income - expense);
  document.getElementById("record-count").textContent = transactions.length + " items";

  showBreakdown(categoryTotals, expense);
  showList();
  drawChart(categoryTotals);
}

// category wise percentage chips
function showBreakdown(totals, totalExpense) {
  const box = document.getElementById("breakdown-container");
  box.innerHTML = "";

  Object.keys(totals).forEach(function (cat) {
    const val = totals[cat];
    const pct = totalExpense > 0 ? ((val / totalExpense) * 100).toFixed(1) : 0;

    const chip = document.createElement("span");
    chip.className = "chip";
    chip.textContent = cat + " - " + pct + "% (" + money(val) + ")";
    box.appendChild(chip);
  });
}

function showList() {
  const list = document.getElementById("tx-list");
  list.innerHTML = "";

  if (transactions.length === 0) {
    list.innerHTML = "<li class='empty'>Nothing added yet</li>";
    return;
  }

  // newest first
  transactions.slice().reverse().forEach(function (t) {
    const li = document.createElement("li");
    li.className = "tx-item";

    const sign = t.type === "income" ? "+" : "-";
    const cls = t.type === "income" ? "text-income" : "text-expense";

    const info = document.createElement("div");
    info.className = "tx-info";
    info.innerHTML = "<strong></strong><small></small>";
    info.querySelector("strong").textContent = t.description;
    info.querySelector("small").textContent = t.category + (t.date ? " | " + t.date : "");

    const actions = document.createElement("div");
    actions.className = "tx-actions";

    const amt = document.createElement("span");
    amt.className = cls + " amount";
    amt.textContent = sign + money(t.amount);

    const editBtn = document.createElement("button");
    editBtn.className = "action-btn";
    editBtn.textContent = "Edit";
    editBtn.onclick = function () { startEdit(t.id); };

    const delBtn = document.createElement("button");
    delBtn.className = "action-btn danger";
    delBtn.textContent = "Delete";
    delBtn.onclick = function () { removeTx(t.id); };

    actions.appendChild(amt);
    actions.appendChild(editBtn);
    actions.appendChild(delBtn);

    li.appendChild(info);
    li.appendChild(actions);
    list.appendChild(li);
  });
}

function drawChart(totals) {
  const canvas = document.getElementById("categoryChart");
  const labels = Object.keys(totals);

  if (chart) {
    chart.destroy();
    chart = null;
  }

  if (labels.length === 0) return;

  chart = new Chart(canvas.getContext("2d"), {
    type: "doughnut",
    data: {
      labels: labels,
      datasets: [{
        data: Object.values(totals),
        backgroundColor: ["#4f46e5", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6", "#ec4899", "#06b6d4"]
      }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { position: "bottom" } }
    }
  });
}

document.getElementById("tx-form").addEventListener("submit", async function (e) {
  e.preventDefault();

  const id = document.getElementById("tx-id").value;

  const payload = {
    description: document.getElementById("desc").value.trim(),
    amount: parseFloat(document.getElementById("amount").value),
    type: document.getElementById("type").value,
    category: document.getElementById("category").value.trim(),
    date: document.getElementById("date").value
  };

  try {
    const res = await fetch(id ? API_URL + "/" + id : API_URL, {
      method: id ? "PUT" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });

    if (!res.ok) throw new Error("could not save");

    resetForm();
    loadTransactions();
  } catch (err) {
    alert("did not save transaction. Please check yor input and try again.");
  }
});

function startEdit(id) {
  const t = transactions.find(function (x) { return x.id === id; });
  if (!t) return;

  document.getElementById("tx-id").value = t.id;
  document.getElementById("desc").value = t.description;
  document.getElementById("amount").value = t.amount;
  document.getElementById("type").value = t.type;
  document.getElementById("category").value = t.category;
  document.getElementById("date").value = t.date || todayStr;

  document.getElementById("form-title").textContent = "Edit Transaction";
  document.getElementById("submit-btn").textContent = "Update";
  document.getElementById("cancel-btn").classList.remove("hidden");
}

function resetForm() {
  document.getElementById("tx-form").reset();
  document.getElementById("tx-id").value = "";
  document.getElementById("date").value = todayStr;
  document.getElementById("form-title").textContent = "Add Transaction";
  document.getElementById("submit-btn").textContent = "Save";
  document.getElementById("cancel-btn").classList.add("hidden");
}

async function removeTx(id) {
  if (!confirm("Delete this entry?")) return;

  try {
    const res = await fetch(API_URL + "/" + id, { method: "DELETE" });
    if (!res.ok) throw new Error("delete failed");
    loadTransactions();
  } catch (err) {
    alert("Failed to delete transaction.");
  }
}

document.getElementById("cancel-btn").addEventListener("click", resetForm);
document.getElementById("search-input").addEventListener("input", loadTransactions);
document.getElementById("filter-type").addEventListener("change", loadTransactions);

loadTransactions();
