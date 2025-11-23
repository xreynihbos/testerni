export default {
  async fetch(request, env) {
    try {
      // Ambil secrets
      const TELEGRAM_TOKEN = env.TELEGRAM_TOKEN;
      const HF_TOKEN = env.HF_TOKEN;

      // Hanya proses POST request
      if (request.method !== "POST") {
        return new Response("Use POST method", { status: 405 });
      }

      // Parsing JSON body dengan aman
      let reqJson;
      try {
        reqJson = await request.json();
      } catch (e) {
        return new Response("Invalid JSON body", { status: 400 });
      }

      const chatId = reqJson.message?.chat?.id;
      const text = reqJson.message?.text;

      if (!chatId || !text) {
        return new Response("Invalid Telegram request", { status: 400 });
      }

      // In-memory chat history per user
      if (!globalThis.chatHistory) globalThis.chatHistory = {};
      if (!globalThis.chatHistory[chatId]) globalThis.chatHistory[chatId] = [];
      globalThis.chatHistory[chatId].push({ role: "user", content: text });

      // Panggil Hugging Face API
      const hfRes = await fetch("https://router.huggingface.co/v1/chat/completions", {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${HF_TOKEN}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          messages: globalThis.chatHistory[chatId],
          model: "meta-llama/Llama-3.2-3B-Instruct:novita",
          stream: false
        })
      });

      const hfData = await hfRes.json();
      const reply = hfData.choices?.[0]?.message?.content || "Maaf, saya tidak bisa membalas sekarang.";

      globalThis.chatHistory[chatId].push({ role: "assistant", content: reply });

      // Kirim balasan ke Telegram
      await fetch(`https://api.telegram.org/bot${TELEGRAM_TOKEN}/sendMessage`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ chat_id: chatId, text: reply })
      });

      return new Response(JSON.stringify({ status: "ok", reply }), { status: 200 });

    } catch (e) {
      return new Response(JSON.stringify({ error: e.toString() }), { status: 500 });
    }
  }
}