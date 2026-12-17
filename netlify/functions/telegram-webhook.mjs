import { getStore } from "@netlify/blobs";

const store = getStore("budget-analyzer");
const json = (body, status=200) => new Response(JSON.stringify(body), {
  status, headers: { "Content-Type": "application/json" }
});

const keyboard = {
  keyboard: [
    [{ text: "➕ Add Expense" }, { text: "💰 Add Income" }],
    [{ text: "🗓️ Expected Expense" }],
    [{ text: "📊 Monthly Summary" }, { text: "❌ Cancel" }],
    [{ text: "❓ Help" }]
  ],
  resize_keyboard: true,
  is_persistent: true
};

export default async (request) => {
  if (request.method !== "POST") return json({error:"POST only"},405);
  const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
  if (!secret || request.headers.get("x-telegram-bot-api-secret-token") !== secret) {
    return json({error:"Unauthorized"},401);
  }

  try {
    const update = await request.json();
    const msg = update.message;
    if (!msg?.text || !msg.chat?.id) return json({ok:true});
    if (String(msg.chat.id) !== String(process.env.TELEGRAM_CHAT_ID)) return json({ok:true});

    const token = process.env.TELEGRAM_BOT_TOKEN;
    const chatId = process.env.TELEGRAM_CHAT_ID;
    if (!token) return json({error:"Bot token is not configured"},500);

    const send = async (message, extra={}) => {
      await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method:"POST",
        headers:{"Content-Type":"application/json"},
        body:JSON.stringify({chat_id:chatId,text:message,reply_markup:keyboard,...extra})
      });
    };

    const text = msg.text.trim();
    const stateKey = `telegram-state-${chatId}`;
    let state = await store.get(stateKey,{type:"json"}) || null;

    if (text === "/start" || text === "/help" || text === "❓ Help") {
      await store.delete(stateKey);
      await send("Welcome to your Personal Budget Analyzer!\n\nChoose an option below. Add Expense or Add Income asks for amount, category and optional note. Expected Expense lets you plan a future payment with its due date.");
      return json({ok:true});
    }

    if (text === "❌ Cancel") {
      await store.delete(stateKey);
      await send("Entry cancelled. Choose an option below.");
      return json({ok:true});
    }

    if (text === "➕ Add Expense" || text === "💰 Add Income") {
      const type = text === "💰 Add Income" ? "income" : "expense";
      await store.setJSON(stateKey,{step:"transaction",type});
      await send(`Adding ${type}.\n\nEnter amount, category and optional note.\nExample: 250 food lunch`);
      return json({ok:true});
    }

    if (text === "🗓️ Expected Expense") {
      await store.setJSON(stateKey,{step:"expected-expense"});
      await send("Plan a future expense. Enter: amount category YYYY-MM-DD optional-note\nExample: 1200 rent 2027-01-05 January rent");
      return json({ok:true});
    }

    if (text === "📊 Monthly Summary") {
      const transactions = await store.get("telegram-transactions",{type:"json"}) || [];
      const expected = await store.get("telegram-expected-expenses",{type:"json"}) || [];
      const month = new Date().toLocaleDateString("en-CA",{timeZone:"Asia/Kolkata"}).slice(0,7);
      const current = transactions.filter(t => t.date?.startsWith(month));
      const planned = expected.filter(t => t.dueDate?.startsWith(month));
      const income = current.filter(t=>t.type==="income").reduce((s,t)=>s+t.amount,0);
      const expense = current.filter(t=>t.type==="expense").reduce((s,t)=>s+t.amount,0);
      const expectedTotal = planned.reduce((s,t)=>s+t.amount,0);
      await send(`📊 Summary for ${month}\n\n💰 Income: ₹${income.toFixed(2)}\n➖ Actual expenses: ₹${expense.toFixed(2)}\n🗓️ Expected expenses: ₹${expectedTotal.toFixed(2)}\n📌 Balance after planned expenses: ₹${(income-expense-expectedTotal).toFixed(2)}`);
      return json({ok:true});
    }

    if (state?.step === "expected-expense") {
      const match = text.match(/^(\d+(?:\.\d{1,2})?)\s+([^\s]+)\s+(\d{4}-\d{2}-\d{2})(?:\s+([\s\S]+))?$/);
      if (!match) {
        await send("Please use: amount category YYYY-MM-DD optional-note\nExample: 1200 rent 2027-01-05 January rent");
        return json({ok:true});
      }
      const [,amount,category,dueDate,note=""] = match;
      const date = new Date(`${dueDate}T00:00:00Z`);
      if (Number.isNaN(date.getTime()) || date.toISOString().slice(0,10) !== dueDate) {
        await send("Please enter a valid due date as YYYY-MM-DD.");
        return json({ok:true});
      }
      const expectedExpense = { id:`tg-exp-${msg.message_id}-${msg.chat.id}`, dueDate, amount:Number(amount), category:category.slice(0,50), note:note.slice(0,200), source:"telegram" };
      const key = "telegram-expected-expenses";
      const current = await store.get(key,{type:"json"}) || [];
      if (!current.some(t=>t.id===expectedExpense.id)) { current.push(expectedExpense); await store.setJSON(key,current); }
      await store.delete(stateKey);
      await send(`✅ Expected expense saved!\n\nAmount: ₹${expectedExpense.amount.toFixed(2)}\nCategory: ${expectedExpense.category}\nDue: ${expectedExpense.dueDate}${expectedExpense.note?`\nNote: ${expectedExpense.note}`:""}`);
      return json({ok:true});
    }

    if (state?.step === "transaction") {
      const match = text.match(/^(\d+(?:\.\d{1,2})?)\s+([^\s]+)(?:\s+([\s\S]+))?$/);
      if (!match) {
        await send("Please enter in this format: amount category optional-note\nExample: 250 food lunch");
        return json({ok:true});
      }
      const [,amount,category,note=""] = match;
      const transaction = {
        id:`tg-${msg.message_id}-${msg.chat.id}`,
        date:new Date().toLocaleDateString("en-CA",{timeZone:"Asia/Kolkata"}),
        type:state.type,
        amount:Number(amount),
        category:category.slice(0,50),
        note:note.slice(0,200),
        method:"Telegram",
        source:"telegram"
      };
      const key = "telegram-transactions";
      const current = await store.get(key,{type:"json"}) || [];
      if (!current.some(t=>t.id===transaction.id)) {
        current.push(transaction);
        await store.setJSON(key,current);
      }
      await store.delete(stateKey);
      await send(`✅ Saved ${transaction.type}!\n\nAmount: ₹${transaction.amount.toFixed(2)}\nCategory: ${transaction.category}${transaction.note?`\nNote: ${transaction.note}`:""}`);
      return json({ok:true});
    }

    await send("Please choose an option using the buttons below. Tap Help if you need instructions.");
    return json({ok:true});
  } catch (e) {
    console.error("Webhook error:",e.message);
    return json({error:"Unable to process message"},500);
  }
};
