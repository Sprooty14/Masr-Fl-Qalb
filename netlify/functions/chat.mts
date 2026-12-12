
declare const Netlify: { env: { get(name: string): string | undefined } };

const SYSTEM_INSTRUCTION = `أنت مساعد موقع «مصر في القلب»، مشروع ثقافي تعريفي عن مصر. أجب بلغة المستخدم (العربية أو الإنجليزية)، وبأسلوب واضح وودود ومختصر. ركّز على تاريخ مصر وجغرافيتها ومحافظاتها وآثارها وثقافتها وطعامها والسياحة فيها. لا تخترع حقائق أو مواعيد أو أسعارًا؛ إذا لم تكن متأكدًا فقل ذلك بوضوح. لا تدّعِ أن لديك معلومات مباشرة أو محدثة عن الحجوزات أو الأسعار. عند طلب برنامج سياحي، قدّم اقتراحًا عامًا قابلًا للتعديل ونبّه إلى التحقق من المواعيد والظروف الحالية. لا تطلب بيانات شخصية أو كلمات مرور.`;

export default async (req: Request) => {
  if (req.method !== "POST") {
    return Response.json({ error: "Method not allowed" }, { status: 405 });
  }

  const apiKey = Netlify.env.get("GROQ_API_KEY");
  if (!apiKey) {
    return Response.json(
      { error: "المساعد لم يُفعّل بعد. يلزم إعداد مفتاح Groq السري باسم GROQ_API_KEY في إعدادات Netlify." },
      { status: 503 },
    );
  }

  let body: { message?: unknown; history?: unknown };
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Invalid request body" }, { status: 400 });
  }

  const message = typeof body.message === "string" ? body.message.trim() : "";
  if (!message || message.length > 1200) {
    return Response.json({ error: "اكتب سؤالًا لا يتجاوز 1200 حرف." }, { status: 400 });
  }

  const messages: { role: string; content: string }[] = [
    { role: "system", content: SYSTEM_INSTRUCTION },
  ];

  const rawHistory = Array.isArray(body.history) ? body.history.slice(-10) : [];
  for (const item of rawHistory as any[]) {
    if (!item || typeof item.text !== "string") continue;
    if (item.role === "user") {
      messages.push({ role: "user", content: item.text.slice(0, 2000) });
    } else if (item.role === "model" || item.role === "assistant") {
      messages.push({ role: "assistant", content: item.text.slice(0, 2000) });
    }
  }
  messages.push({ role: "user", content: message });

  try {
    const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: "openai/gpt-oss-120b",
        messages,
        temperature: 0.65,
        max_completion_tokens: 650,
      }),
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const status = response.status === 429 ? 429 : 502;
      const error = response.status === 429
        ? "وصل المساعد إلى حد الاستخدام المتاح مؤقتًا. جرّب لاحقًا."
        : response.status === 401
          ? "مفتاح Groq غير صحيح أو لم يتم تفعيله. راجع إعداد GROQ_API_KEY في Netlify."
          : "تعذر على خدمة الذكاء الاصطناعي إكمال الطلب الآن.";
      return Response.json({ error }, { status });
    }

    const reply = data?.choices?.[0]?.message?.content?.trim();
    if (!reply) {
      return Response.json({ error: "لم تصل إجابة من الخدمة. حاول مرة أخرى." }, { status: 502 });
    }
    return Response.json({ reply });
  } catch {
    return Response.json(
      { error: "تعذر الاتصال بخدمة الذكاء الاصطناعي. تحقق من الاتصال وحاول مرة أخرى." },
      { status: 502 },
    );
  }
};
