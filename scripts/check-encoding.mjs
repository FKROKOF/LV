// Check raw API response encoding
const res = await fetch("http://localhost:3000/api/auth/forgot-password", {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ account: "13996908525" }),
});
const text = await res.text();
console.log("Status:", res.status);
console.log("Text bytes:", Buffer.from(text).toString("hex").slice(0, 100));
const json = JSON.parse(text);
console.log("Parsed question:", JSON.stringify(json.question));
console.log("Length:", json.question.length);
console.log("First char code:", json.question.charCodeAt(0));
console.log("Is chinese:", /[\u4e00-\u9fff]/.test(json.question));
