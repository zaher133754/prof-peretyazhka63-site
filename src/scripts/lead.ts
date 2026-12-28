function phoneDigits(value: string) {
  const digits = value.replace(/\D/g, "");
  return digits.replace(/^[78](?=\d{10}$)/, "");
}

function maskPhone(input: HTMLInputElement) {
  input.addEventListener("input", () => {
    input.setCustomValidity("");
    const raw = input.value;
    const pos = input.selectionStart ?? raw.length;
    const digits = phoneDigits(raw);
    if (digits.length > 10) return;
    const fromEnd = raw.slice(pos).replace(/\D/g, "").length;
    const formatted = digits
      .replace(/^(\d{1,3})/, "($1")
      .replace(/^(\(\d{3})(\d)/, "$1) $2")
      .replace(/(\) \d{3})(\d)/, "$1-$2")
      .replace(/(-\d{2})(\d)/, "$1-$2");
    input.value = formatted;
    let caret = formatted.length;
    let remaining = fromEnd;
    while (caret && remaining) if (/\d/.test(formatted[--caret])) remaining--;
    input.setSelectionRange(caret, caret);
  });
}

// Prefix is outside the editable control, including when a full number is pasted.
export function bindLead(form: HTMLFormElement, success: () => void) {
  const phone = form.querySelector<HTMLInputElement>("[name=phone]")!;
  const send = form.querySelector<HTMLButtonElement>(".send")!;
  const error = form.querySelector<HTMLElement>(".error")!;
  const label = send.querySelector("span")!;
  maskPhone(phone);
  form.onsubmit = async (event) => {
    event.preventDefault();
    if (send.disabled) return;
    const digits = phoneDigits(phone.value);
    if (!/^\d{10}$/.test(digits)) {
      phone.setCustomValidity("После кода +7 введите 10 цифр номера.");
      phone.reportValidity();
      return;
    }
    const body = new FormData(form);
    body.set("phone", "+7" + digits);
    const previous = label.textContent;
    label.textContent = "Отправляем…";
    send.disabled = true;
    send.setAttribute("aria-busy", "true");
    error.textContent = "";
    try {
      const response = await fetch(form.action, { method: "POST", body });
      const data = await response.json();
      if (!response.ok || !data.ok) {
        error.textContent =
          data.message || "Не удалось отправить заявку. Попробуйте ещё раз.";
        return;
      }
      form.reset();
      success();
    } catch {
      error.textContent =
        "Не удалось связаться с сервером. Проверьте подключение и повторите отправку.";
    } finally {
      send.disabled = false;
      send.removeAttribute("aria-busy");
      label.textContent = previous;
    }
  };
}
