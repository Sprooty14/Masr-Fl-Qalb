
export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // AI assistant endpoint
    if (
      url.pathname === "/api/chat" ||
      url.pathname === "/.netlify/functions/chat"
    ) {
      if (request.method !== "POST") {
        return Response.json({ error: "Method not allowed" }, { status: 405 });
      }

      try {
        if (!env.GROQ_API_KEY) {
          return Response.json({ error: "AI key is missing" }, { status: 500 });
        }

        const body = await request.json();
        const message = body.message;

        if (!message) {
          return Response.json({ error: "Message is required" }, { status: 400 });
        }

        const history = Array.isArray(body.history) ? body.history : [];

        const messages = [
          {
            role: "system",
            content: "You are the helpful AI assistant for the Masr Fi Alqalb website. Answer clearly and help visitors learn about Egypt."
          },
          ...history.map(item => ({
            role: item.role === "assistant" ? "assistant" : "user",
            content: String(item.text || item.content || "")
          })).filter(item => item.content),
          { role: "user", content: String(message) }
        ];

        const response = await fetch(
          "https://api.groq.com/openai/v1/chat/completions",
          {
            method: "POST",
            headers: {
              "Authorization": `Bearer ${env.GROQ_API_KEY}`,
              "Content-Type": "application/json"
            },
            body: JSON.stringify({
              model: "openai/gpt-oss-120b",
              messages,
              temperature: 0.7
            })
          }
        );

        if (!response.ok) {
  const errorText = await response.text();
  return Response.json({
    error: "Groq API Error",
    status: response.status,
    details: errorText
  }, { status: 502 });
        }

        const data = await response.json();
        const reply = data.choices?.[0]?.message?.content;

        return Response.json({ reply: reply || "لم أتمكن من إنشاء رد." });

      } catch (error) {
        return Response.json({ error: "Something went wrong" }, { status: 500 });
      }
    }

    // Serve the website normally
    return env.ASSETS.fetch(request);
  }
};
