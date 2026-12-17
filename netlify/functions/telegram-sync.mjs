import { getStore } from "@netlify/blobs";
const store = getStore("budget-analyzer");
export default async () => {
  const transactions = await store.get("telegram-transactions",{type:"json"}) || [];
  const expectedExpenses = await store.get("telegram-expected-expenses",{type:"json"}) || [];
  return new Response(JSON.stringify({transactions,expectedExpenses}),{
    headers:{"Content-Type":"application/json","Cache-Control":"no-store"}
  });
};
