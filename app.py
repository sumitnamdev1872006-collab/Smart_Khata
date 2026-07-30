import json
import os

from flask import Flask, jsonify, request
from flask_cors import CORS

app = Flask(__name__)
CORS(app)

DB_FILE = "db.json"


def load_data():
    if not os.path.exists(DB_FILE):
        return []
    try:
        with open(DB_FILE, "r") as f:
            return json.load(f)
    except Exception as e:
        # file empty or broken json
        print("could not read db.json ->", e)
        return []


def save_data(data):
    with open(DB_FILE, "w") as f:
        json.dump(data, f, indent=2)


@app.route("/api/transactions", methods=["GET"])
def get_transactions():
    rows = load_data()

    search = request.args.get("search", "").lower().strip()
    tx_type = request.args.get("type", "").strip()
    category = request.args.get("category", "").strip()

    if search:
        rows = [r for r in rows if search in r["description"].lower()
                or search in r["category"].lower()]

    if tx_type and tx_type != "all":
        rows = [r for r in rows if r["type"] == tx_type]

    if category and category != "all":
        rows = [r for r in rows if r["category"].lower() == category.lower()]

    return jsonify(rows)


@app.route("/api/transactions", methods=["POST"])
def add_transaction():
    data = request.get_json() or {}

    desc = (data.get("description") or "").strip()
    category = (data.get("category") or "").strip()
    tx_type = data.get("type", "expense")
    date_str = (data.get("date") or "").strip()

    try:
        amount = float(data.get("amount", 0))
    except (ValueError, TypeError):
        return jsonify({"error": "amount should be a number"}), 400

    if not desc or not category or amount <= 0:
        return jsonify({"error": "description, category and amount are required"}), 400

    if tx_type not in ("income", "expense"):
        tx_type = "expense"

    transactions = load_data()

    new_id = 1
    if transactions:
        new_id = max(t["id"] for t in transactions) + 1

    new_tx = {
        "id": new_id,
        "description": desc,
        "amount": amount,
        "type": tx_type,
        "category": category,
        "date": date_str,
    }

    transactions.append(new_tx)
    save_data(transactions)
    return jsonify(new_tx), 201


@app.route("/api/transactions/<int:tx_id>", methods=["PUT"])
def update_transaction(tx_id):
    data = request.get_json() or {}
    transactions = load_data()

    old = None
    for t in transactions:
        if t["id"] == tx_id:
            old = t
            break

    if old is None:
        return jsonify({"error": "not found"}), 404

    try:
        amount = float(data.get("amount", old["amount"]))
    except (ValueError, TypeError):
        return jsonify({"error": "amount should be a number"}), 400

    old["description"] = (data.get("description") or old["description"]).strip()
    old["amount"] = amount
    old["type"] = data.get("type", old["type"])
    old["category"] = (data.get("category") or old["category"]).strip()
    old["date"] = (data.get("date") or old.get("date", "")).strip()

    save_data(transactions)
    return jsonify(old)


@app.route("/api/transactions/<int:tx_id>", methods=["DELETE"])
def delete_transaction(tx_id):
    transactions = load_data()
    left = [t for t in transactions if t["id"] != tx_id]

    if len(left) == len(transactions):
        return jsonify({"error": "not found"}), 404

    save_data(left)
    return jsonify({"deleted": tx_id})


if __name__ == "__main__":
    app.run(debug=True, port=5000)