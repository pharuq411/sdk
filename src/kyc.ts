const esc = (s: string) =>
  s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

export type KycDocType = "passport" | "national_id" | "drivers_license";

export interface KycFile {
  side: "front" | "back";
  file: File;
  dataUrl: string;
}

export interface KycSubmission {
  docType: KycDocType;
  files: KycFile[];
}

type KycStep = "select" | "upload" | "confirm" | "done";

interface KycState {
  step: KycStep;
  docType: KycDocType | null;
  files: KycFile[];
  submitting: boolean;
  error: string | null;
}

const DOC_TYPES: { value: KycDocType; label: string; sides: ("front" | "back")[] }[] = [
  { value: "passport", label: "Passport", sides: ["front"] },
  { value: "national_id", label: "National ID", sides: ["front", "back"] },
  { value: "drivers_license", label: "Driver's License", sides: ["front", "back"] },
];

const SIDE_LABEL: Record<"front" | "back", string> = {
  front: "Front side",
  back: "Back side",
};

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error("Failed to read file"));
    reader.readAsDataURL(file);
  });
}

function renderStepIndicator(step: KycStep): string {
  const steps: { key: KycStep; label: string }[] = [
    { key: "select", label: "Document Type" },
    { key: "upload", label: "Upload" },
    { key: "confirm", label: "Confirm" },
  ];
  const current = steps.findIndex((s) => s.key === step);
  return `
    <div class="kyc-steps">
      ${steps
        .map(
          (s, i) => `
        <div class="kyc-step ${i < current ? "kyc-step--done" : ""} ${i === current ? "kyc-step--active" : ""}">
          <div class="kyc-step__dot">${i < current ? "✓" : i + 1}</div>
          <span class="kyc-step__label">${esc(s.label)}</span>
        </div>
        ${i < steps.length - 1 ? '<div class="kyc-step__line"></div>' : ""}
      `,
        )
        .join("")}
    </div>
  `;
}

function renderSelectStep(): string {
  return `
    <div class="kyc-body">
      <h2 class="kyc-title">Select document type</h2>
      <p class="kyc-subtitle">Choose the type of identity document you will upload.</p>
      <div class="kyc-doc-types">
        ${DOC_TYPES.map(
          (d) => `
          <button class="kyc-doc-btn" data-doc-type="${d.value}">
            <span class="kyc-doc-icon">${docIcon(d.value)}</span>
            <span class="kyc-doc-label">${esc(d.label)}</span>
            <span class="kyc-doc-sides">${d.sides.length === 1 ? "1 side" : "2 sides"}</span>
          </button>
        `,
        ).join("")}
      </div>
    </div>
  `;
}

function docIcon(type: KycDocType): string {
  switch (type) {
    case "passport":
      return "🛂";
    case "national_id":
      return "🪪";
    case "drivers_license":
      return "🚗";
  }
}

function renderUploadStep(state: KycState): string {
  const doc = DOC_TYPES.find((d) => d.value === state.docType)!;
  return `
    <div class="kyc-body">
      <h2 class="kyc-title">Upload ${esc(doc.label)}</h2>
      <p class="kyc-subtitle">Upload a clear photo or scan. Max 10 MB per file. JPG, PNG or PDF.</p>
      <div class="kyc-upload-slots">
        ${doc.sides
          .map((side) => {
            const existing = state.files.find((f) => f.side === side);
            return `
            <div class="kyc-upload-slot" data-side="${side}">
              <div class="kyc-upload-label">${esc(SIDE_LABEL[side])}</div>
              ${
                existing
                  ? `<div class="kyc-upload-preview">
                      ${existing.file.type === "application/pdf" ? `<div class="kyc-upload-pdf">📄 ${esc(existing.file.name)}</div>` : `<img src="${esc(existing.dataUrl)}" alt="${esc(SIDE_LABEL[side])}" class="kyc-upload-img" />`}
                      <button class="kyc-upload-remove" data-side="${side}" aria-label="Remove">✕</button>
                    </div>`
                  : `<label class="kyc-upload-area" for="kyc-file-${side}">
                      <span class="kyc-upload-icon">⬆</span>
                      <span>Click or drag to upload</span>
                      <input id="kyc-file-${side}" type="file" accept="image/jpeg,image/png,application/pdf" class="kyc-file-input" data-side="${side}" />
                    </label>`
              }
            </div>
          `;
          })
          .join("")}
      </div>
      ${state.error ? `<p class="kyc-error">${esc(state.error)}</p>` : ""}
      <div class="kyc-actions">
        <button class="kyc-btn kyc-btn--ghost" data-action="back">Back</button>
        <button class="kyc-btn kyc-btn--primary" data-action="next"
          ${state.files.length < doc.sides.length ? "disabled" : ""}>
          Continue
        </button>
      </div>
    </div>
  `;
}

function renderConfirmStep(state: KycState): string {
  const doc = DOC_TYPES.find((d) => d.value === state.docType)!;
  return `
    <div class="kyc-body">
      <h2 class="kyc-title">Review & submit</h2>
      <p class="kyc-subtitle">Please confirm your documents before submitting.</p>
      <div class="kyc-confirm-doc">
        <span class="kyc-confirm-icon">${docIcon(doc.value)}</span>
        <span class="kyc-confirm-type">${esc(doc.label)}</span>
      </div>
      <div class="kyc-confirm-files">
        ${state.files
          .map(
            (f) => `
          <div class="kyc-confirm-file">
            <span class="kyc-confirm-side">${esc(SIDE_LABEL[f.side])}</span>
            ${f.file.type === "application/pdf" ? `<span class="kyc-confirm-filename">📄 ${esc(f.file.name)}</span>` : `<img src="${esc(f.dataUrl)}" alt="${esc(SIDE_LABEL[f.side])}" class="kyc-confirm-img" />`}
          </div>
        `,
          )
          .join("")}
      </div>
      ${state.error ? `<p class="kyc-error">${esc(state.error)}</p>` : ""}
      <div class="kyc-actions">
        <button class="kyc-btn kyc-btn--ghost" data-action="back" ${state.submitting ? "disabled" : ""}>Back</button>
        <button class="kyc-btn kyc-btn--primary" data-action="submit" ${state.submitting ? "disabled" : ""}>
          ${state.submitting ? '<span class="kyc-spinner"></span> Submitting…' : "Submit"}
        </button>
      </div>
    </div>
  `;
}

function renderDoneStep(): string {
  return `
    <div class="kyc-body kyc-body--center">
      <div class="kyc-done-icon">✅</div>
      <h2 class="kyc-title">Submitted successfully</h2>
      <p class="kyc-subtitle">Your documents are under review. We'll notify you once verification is complete.</p>
    </div>
  `;
}

function render(container: Element, state: KycState): void {
  const stepContent =
    state.step === "select"
      ? renderSelectStep()
      : state.step === "upload"
        ? renderUploadStep(state)
        : state.step === "confirm"
          ? renderConfirmStep(state)
          : renderDoneStep();

  container.innerHTML = `
    <div class="kyc-wizard">
      ${state.step !== "done" ? renderStepIndicator(state.step) : ""}
      ${stepContent}
    </div>
  `;
}

function attachListeners(
  container: Element,
  state: KycState,
  onSubmit: (submission: KycSubmission) => Promise<void>,
): void {
  // Step: select — doc type buttons
  container.querySelectorAll<HTMLButtonElement>(".kyc-doc-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.docType = btn.dataset["docType"] as KycDocType;
      state.step = "upload";
      state.files = [];
      state.error = null;
      render(container, state);
      attachListeners(container, state, onSubmit);
    });
  });

  // Step: upload — file inputs
  container.querySelectorAll<HTMLInputElement>(".kyc-file-input").forEach((input) => {
    input.addEventListener("change", () => {
      void handleFileChange(input, container, state, onSubmit);
    });
  });

  // Step: upload — drag-and-drop
  container.querySelectorAll<HTMLLabelElement>(".kyc-upload-area").forEach((area) => {
    area.addEventListener("dragover", (e) => {
      e.preventDefault();
      area.classList.add("kyc-upload-area--drag");
    });
    area.addEventListener("dragleave", () => {
      area.classList.remove("kyc-upload-area--drag");
    });
    area.addEventListener("drop", (e) => {
      e.preventDefault();
      area.classList.remove("kyc-upload-area--drag");
      const side = (area.closest<HTMLElement>(".kyc-upload-slot")?.dataset["side"] ?? "front") as
        | "front"
        | "back";
      const file = e.dataTransfer?.files[0];
      if (file) void handleFile(file, side, container, state, onSubmit);
    });
  });

  // Step: upload — remove buttons
  container.querySelectorAll<HTMLButtonElement>(".kyc-upload-remove").forEach((btn) => {
    btn.addEventListener("click", () => {
      const side = btn.dataset["side"] as "front" | "back";
      state.files = state.files.filter((f) => f.side !== side);
      state.error = null;
      render(container, state);
      attachListeners(container, state, onSubmit);
    });
  });

  // Back button
  const backBtn = container.querySelector<HTMLButtonElement>('[data-action="back"]');
  backBtn?.addEventListener("click", () => {
    state.step = state.step === "upload" ? "select" : "upload";
    state.error = null;
    render(container, state);
    attachListeners(container, state, onSubmit);
  });

  // Continue button (upload → confirm)
  const nextBtn = container.querySelector<HTMLButtonElement>('[data-action="next"]');
  nextBtn?.addEventListener("click", () => {
    state.step = "confirm";
    state.error = null;
    render(container, state);
    attachListeners(container, state, onSubmit);
  });

  // Submit button
  const submitBtn = container.querySelector<HTMLButtonElement>('[data-action="submit"]');
  submitBtn?.addEventListener("click", () => {
    void handleSubmit(container, state, onSubmit);
  });
}

async function handleFileChange(
  input: HTMLInputElement,
  container: Element,
  state: KycState,
  onSubmit: (submission: KycSubmission) => Promise<void>,
): Promise<void> {
  const file = input.files?.[0];
  if (!file) return;
  const side = input.dataset["side"] as "front" | "back";
  await handleFile(file, side, container, state, onSubmit);
}

async function handleFile(
  file: File,
  side: "front" | "back",
  container: Element,
  state: KycState,
  onSubmit: (submission: KycSubmission) => Promise<void>,
): Promise<void> {
  const ALLOWED = ["image/jpeg", "image/png", "application/pdf"];
  const MAX_BYTES = 10 * 1024 * 1024;

  if (!ALLOWED.includes(file.type)) {
    state.error = "Only JPG, PNG or PDF files are allowed.";
    render(container, state);
    attachListeners(container, state, onSubmit);
    return;
  }
  if (file.size > MAX_BYTES) {
    state.error = "File exceeds the 10 MB limit.";
    render(container, state);
    attachListeners(container, state, onSubmit);
    return;
  }

  const dataUrl = await readFileAsDataUrl(file);
  state.files = state.files.filter((f) => f.side !== side);
  state.files.push({ side, file, dataUrl });
  state.error = null;
  render(container, state);
  attachListeners(container, state, onSubmit);
}

async function handleSubmit(
  container: Element,
  state: KycState,
  onSubmit: (submission: KycSubmission) => Promise<void>,
): Promise<void> {
  if (!state.docType) return;
  state.submitting = true;
  state.error = null;
  render(container, state);
  attachListeners(container, state, onSubmit);

  try {
    await onSubmit({ docType: state.docType, files: state.files });
    state.step = "done";
  } catch (err) {
    state.error = err instanceof Error ? err.message : "Submission failed. Please try again.";
    state.submitting = false;
  }

  render(container, state);
  attachListeners(container, state, onSubmit);
}

export function initKyc(
  selector = "[data-kyc]",
  onSubmit: (submission: KycSubmission) => Promise<void> = defaultSubmit,
): void {
  const container = document.querySelector(selector);
  if (!container) return;

  const state: KycState = {
    step: "select",
    docType: null,
    files: [],
    submitting: false,
    error: null,
  };

  render(container, state);
  attachListeners(container, state, onSubmit);
}

async function defaultSubmit(submission: KycSubmission): Promise<void> {
  const form = new FormData();
  form.append("doc_type", submission.docType);
  submission.files.forEach((f) => form.append(`file_${f.side}`, f.file, f.file.name));

  const endpoint =
    (typeof document !== "undefined" &&
      document.querySelector<HTMLElement>("[data-kyc]")?.dataset["kycEndpoint"]) ||
    "/api/kyc/upload";

  const res = await fetch(endpoint, { method: "POST", body: form });
  if (!res.ok) {
    const msg = await res.text().catch(() => res.statusText);
    throw new Error(msg || `Upload failed (${res.status})`);
  }
}
