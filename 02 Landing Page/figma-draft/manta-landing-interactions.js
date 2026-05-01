(function initModule(root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
    return;
  }

  root.MantaLanding = factory();
})(typeof globalThis !== "undefined" ? globalThis : this, function createMantaLanding() {
  const STORAGE_KEY = "mantaEarlyAccessLeads";
  const REQUIRED_SURVEY_FIELDS = [
    "firstName",
    "lastName",
    "country",
    "gender",
    "swimFrequency",
    "swimLocation",
    "painPoint",
    "featureRanking",
    "priceRange",
    "openQuestion",
  ];
  const APP_PHONE_ORDER = ["setup", "route", "live", "review", "clips"];
  const PHONE_ROTATION_DELAY_MS = 640;

  const APP_TABS = {
    setup: {
      label: "Setup",
      image: "../assets/app-screens-v7/manta-app-mode-home-v7.png",
      alt: "Manta app mode setup screen",
    },
    route: {
      label: "Plan",
      image: "../assets/app-screens-v7/manta-app-route-planner-v7.png",
      alt: "Manta app route planning screen",
    },
    live: {
      label: "Live",
      image: "../assets/app-screens-v7/manta-app-active-pacing-v7.png",
      alt: "Manta app active pacing screen",
    },
    review: {
      label: "Review",
      image: "../assets/app-screens-v7/manta-app-swim-review-v7.png",
      alt: "Manta app swim review screen",
    },
    clips: {
      label: "Clips",
      image: "../assets/app-screens-v7/manta-app-community-gallery-v7.png",
      alt: "Manta app clips gallery screen",
    },
  };

  const MODE_DETAILS = {
    training: {
      label: "Training Mode",
      title: "A robotic training partner for open water.",
      copy: "Plan the route, set a target pace, and let Manta lead a visible line through lakes, bays, or near-shore water.",
      steps: ["Plan route", "Set pace target", "Follow Manta", "Review swim data"],
    },
    capture: {
      label: "Capture Mode",
      title: "Hands-free swim footage without a shore crew.",
      copy: "Pick a capture angle and let Manta follow beside the swimmer to generate training clips and social-ready water-sport content.",
      steps: ["Select capture angle", "Launch Manta", "Auto-follow and film", "Save highlights"],
    },
  };

  function normalizeEmail(email) {
    return String(email || "").trim().toLowerCase();
  }

  function validateEmail(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normalizeEmail(email));
  }

  function isFieldFilled(value) {
    if (Array.isArray(value)) return value.length > 0;
    if (typeof value === "boolean") return value;
    return Boolean(String(value || "").trim());
  }

  function getMissingSurveyFields(data) {
    const source = data || {};
    return REQUIRED_SURVEY_FIELDS.filter((field) => !isFieldFilled(source[field]));
  }

  function normalizeList(value) {
    if (Array.isArray(value)) return value.map(normalizeText).filter(Boolean);
    const normalized = normalizeText(value);
    return normalized ? [normalized] : [];
  }

  function createLeadPayload(data, submittedAt) {
    const source = data || {};
    const email = normalizeEmail(source.email);

    if (!validateEmail(email)) {
      throw new Error("Please enter a valid email.");
    }

    const missing = getMissingSurveyFields(source);
    if (missing.length > 0) {
      throw new Error(`Missing required survey fields: ${missing.join(", ")}`);
    }

    return {
      firstName: normalizeText(source.firstName),
      lastName: normalizeText(source.lastName),
      email,
      source: "manta-landing-page",
      submittedAt: submittedAt || new Date().toISOString(),
      survey: {
        country: normalizeText(source.country),
        gender: normalizeText(source.gender),
        swimLocation: normalizeList(source.swimLocation),
        swimFrequency: normalizeText(source.swimFrequency),
        painPoint: normalizeList(source.painPoint),
        featureRanking: normalizeList(source.featureRanking),
        priceRange: normalizeText(source.priceRange),
        openQuestion: normalizeText(source.openQuestion),
      },
    };
  }

  function normalizeText(value) {
    return String(value || "").trim().replace(/\s+/g, " ");
  }

  function getAppTab(key) {
    return APP_TABS[key] || APP_TABS.setup;
  }

  function getPhonePositions(key) {
    const activeKey = APP_TABS[key] ? key : "setup";
    const activeIndex = APP_PHONE_ORDER.indexOf(activeKey);
    const positions = {};

    APP_PHONE_ORDER.forEach((phoneKey, index) => {
      const offset = (index - activeIndex + APP_PHONE_ORDER.length) % APP_PHONE_ORDER.length;

      if (offset === 0) positions[phoneKey] = "front";
      else if (offset === 1) positions[phoneKey] = "right";
      else if (offset === 2) positions[phoneKey] = "rearRight";
      else if (offset === 3) positions[phoneKey] = "rearLeft";
      else positions[phoneKey] = "left";
    });

    return positions;
  }

  function getClockwiseRotationPath(currentKey, targetKey) {
    const current = APP_TABS[currentKey] ? currentKey : "setup";
    const target = APP_TABS[targetKey] ? targetKey : "setup";
    const path = [];
    let cursor = APP_PHONE_ORDER.indexOf(current);

    do {
      const nextKey = APP_PHONE_ORDER[cursor];
      if (nextKey === target && path.length === 0) {
        path.push(target);
        break;
      }

      cursor = (cursor + 1) % APP_PHONE_ORDER.length;
      path.push(APP_PHONE_ORDER[cursor]);
    } while (APP_PHONE_ORDER[cursor] !== target);

    return path;
  }

  function getModeDetails(key) {
    return MODE_DETAILS[key] || MODE_DETAILS.training;
  }

  function addPressEffect(element) {
    element.classList.add("is-pressed");
    window.setTimeout(() => element.classList.remove("is-pressed"), 180);
  }

  function scrollToSection(documentRef, target) {
    const section = documentRef.querySelector(`[data-section="${target}"]`);
    if (!section) return;

    section.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function applyAppTabState(documentRef, key) {
    const tab = getAppTab(key);
    const activeKey = APP_TABS[key] ? key : "setup";
    const stage = documentRef.querySelector("[data-phone-stage]");

    if (stage) stage.dataset.activePhone = activeKey;

    documentRef.querySelectorAll("[data-app-tab]").forEach((element) => {
      const isActive = element.dataset.appTab === activeKey;
      element.classList.toggle("is-active", isActive);
      element.setAttribute("aria-pressed", String(isActive));
    });

    const positions = getPhonePositions(activeKey);
    documentRef.querySelectorAll("[data-phone-key]").forEach((phone) => {
      const position = positions[phone.dataset.phoneKey] || "rear";
      phone.dataset.phonePosition = position;
      phone.classList.toggle("is-front", position === "front");
      phone.classList.toggle("is-left", position === "left");
      phone.classList.toggle("is-right", position === "right");
      phone.classList.toggle("is-rear-right", position === "rearRight");
      phone.classList.toggle("is-rear-left", position === "rearLeft");
      phone.setAttribute("aria-hidden", String(position !== "front"));
    });

    return tab;
  }

  function setActiveAppTab(documentRef, key) {
    const stage = documentRef.querySelector("[data-phone-stage]");
    const currentKey = stage && stage.dataset.activePhone ? stage.dataset.activePhone : "setup";
    const path = getClockwiseRotationPath(currentKey, key);

    if (stage && stage.dataset.rotationTimer) {
      window.clearTimeout(Number(stage.dataset.rotationTimer));
      delete stage.dataset.rotationTimer;
    }

    const applyNext = (index) => {
      applyAppTabState(documentRef, path[index]);
      if (index >= path.length - 1 || !stage) {
        if (stage) delete stage.dataset.rotationTimer;
        return;
      }

      stage.dataset.rotationTimer = String(window.setTimeout(() => applyNext(index + 1), PHONE_ROTATION_DELAY_MS));
    };

    applyNext(0);
  }

  function setActiveMode(documentRef, key) {
    const details = getModeDetails(key);
    const activeKey = MODE_DETAILS[key] ? key : "training";

    documentRef.querySelectorAll("[data-mode]").forEach((element) => {
      const isActive = element.dataset.mode === activeKey;
      element.classList.toggle("is-active", isActive);
      element.setAttribute("aria-pressed", String(isActive));
    });

    const label = documentRef.querySelector("[data-mode-label]");
    const title = documentRef.querySelector("[data-mode-title]");
    const copy = documentRef.querySelector("[data-mode-copy]");
    const steps = documentRef.querySelector("[data-mode-steps]");

    if (label) label.textContent = details.label;
    if (title) title.textContent = details.title;
    if (copy) copy.textContent = details.copy;
    if (steps) {
      steps.innerHTML = "";
      details.steps.forEach((step, index) => {
        const item = documentRef.createElement("li");
        item.innerHTML = `<span>${String(index + 1).padStart(2, "0")}</span>${step}`;
        steps.appendChild(item);
      });
    }
  }

  function getFormData(form) {
    const formData = new FormData(form);
    return {
      firstName: formData.get("firstName"),
      lastName: formData.get("lastName"),
      email: formData.get("email"),
      country: formData.get("country"),
      gender: formData.get("gender"),
      swimLocation: formData.getAll("swimLocation"),
      swimFrequency: formData.get("swimFrequency"),
      painPoint: formData.getAll("painPoint"),
      featureRanking: formData.getAll("featureRanking"),
      priceRange: formData.get("priceRange"),
      openQuestion: formData.get("openQuestion"),
    };
  }

  function setFormStatus(form, message, type) {
    const status = form.querySelector("[data-form-status]");
    if (!status) return;

    status.textContent = message;
    status.dataset.status = type || "info";
  }

  function revealSurvey(form) {
    const panel = form.querySelector("[data-survey-panel]");
    if (!panel) return;

    form.dataset.stage = "survey";
    panel.hidden = false;
    panel.classList.add("is-visible");

    const submit = form.querySelector("[data-submit-label]");
    if (submit) submit.textContent = "Submit survey";

    setFormStatus(form, "A few quick questions help us shape the first release.", "info");

    const firstOption = panel.querySelector("input");
    if (firstOption) firstOption.focus({ preventScroll: true });
  }

  function storeLead(windowRef, payload) {
    if (!windowRef.localStorage) return;

    const existing = JSON.parse(windowRef.localStorage.getItem(STORAGE_KEY) || "[]");
    existing.push(payload);
    windowRef.localStorage.setItem(STORAGE_KEY, JSON.stringify(existing));
  }

  function handleLeadSubmit(event) {
    event.preventDefault();

    const form = event.currentTarget;
    const windowRef = form.ownerDocument.defaultView || window;
    const data = getFormData(form);

    if (!validateEmail(data.email)) {
      setFormStatus(form, "Enter a valid email to continue.", "error");
      const email = form.querySelector("[name='email']");
      if (email) email.focus();
      return;
    }

    if (form.dataset.stage !== "survey") {
      revealSurvey(form);
      return;
    }

    try {
      const payload = createLeadPayload(data);
      storeLead(windowRef, payload);
      form.classList.add("is-complete");
      setFormStatus(form, "Signal locked. You are on the early access research list.", "success");

      const success = form.querySelector("[data-success-panel]");
      if (success) success.hidden = false;

      form.dispatchEvent(
        new windowRef.CustomEvent("mantaLeadSubmitted", {
          bubbles: true,
          detail: payload,
        }),
      );
    } catch (error) {
      setFormStatus(form, error.message, "error");
    }
  }

  function wireNavigation(documentRef) {
    documentRef.querySelectorAll("[data-scroll-target]").forEach((button) => {
      button.addEventListener("click", () => {
        addPressEffect(button);
        if (button.dataset.modeJump) setActiveMode(documentRef, button.dataset.modeJump);
        if (button.dataset.appTabJump) setActiveAppTab(documentRef, button.dataset.appTabJump);
        scrollToSection(documentRef, button.dataset.scrollTarget);

        if (button.dataset.scrollTarget === "early-access") {
          window.setTimeout(() => {
            const email = documentRef.querySelector("[name='email']");
            if (email) email.focus({ preventScroll: true });
          }, 520);
        }
      });
    });

    const sections = Array.from(documentRef.querySelectorAll("[data-section]"));
    if (!("IntersectionObserver" in window) || sections.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;

          const key = entry.target.dataset.section;
          documentRef.querySelectorAll("[data-scroll-target]").forEach((button) => {
            button.classList.toggle("is-active", button.dataset.scrollTarget === key);
          });
        });
      },
      { rootMargin: "-30% 0px -58% 0px", threshold: 0.01 },
    );

    sections.forEach((section) => observer.observe(section));
  }

  function init(documentRef) {
    const doc = documentRef || document;

    wireNavigation(doc);

    doc.querySelectorAll("[data-app-tab]").forEach((button) => {
      button.addEventListener("click", () => {
        addPressEffect(button);
        setActiveAppTab(doc, button.dataset.appTab);
      });
    });

    doc.querySelectorAll("[data-mode]").forEach((button) => {
      button.addEventListener("click", () => {
        addPressEffect(button);
        setActiveMode(doc, button.dataset.mode);
      });
    });

    doc.querySelectorAll("[data-key-activate]").forEach((element) => {
      element.addEventListener("keydown", (event) => {
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        element.click();
      });
    });

    const form = doc.querySelector("[data-lead-form]");
    if (form) form.addEventListener("submit", handleLeadSubmit);

    setActiveAppTab(doc, "setup");
    setActiveMode(doc, "training");
  }

  if (typeof document !== "undefined") {
    if (document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", () => init(document));
    } else {
      init(document);
    }
  }

  return {
    validateEmail,
    normalizeEmail,
    getMissingSurveyFields,
    createLeadPayload,
    getAppTab,
    getClockwiseRotationPath,
    getPhonePositions,
    getModeDetails,
    init,
    setActiveAppTab,
    setActiveMode,
  };
});
