const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const {
  validateEmail,
  normalizeEmail,
  getMissingSurveyFields,
  createLeadPayload,
  getAppTab,
  getClockwiseRotationPath,
  getPhonePositions,
  getModeDetails,
} = require("./manta-landing-interactions.js");

function pngHasAlpha(file) {
  const data = fs.readFileSync(file);
  assert.equal(data.toString("ascii", 1, 4), "PNG");

  const colorType = data[25];
  return colorType === 4 || colorType === 6 || data.includes(Buffer.from("tRNS"));
}

test("landing nav brand uses the transparent dark logo asset", () => {
  const transparentLogo = path.join(
    __dirname,
    "..",
    "..",
    "output",
    "logo",
    "manta-abstract-motion-option3-dark-transparent.png",
  );
  const pages = [
    {
      file: path.join(__dirname, "..", "..", "index.html"),
      src: "./output/logo/manta-abstract-motion-option3-dark-transparent.png",
    },
    {
      file: path.join(__dirname, "manta-landing-static.html"),
      src: "../../output/logo/manta-abstract-motion-option3-dark-transparent.png",
    },
  ];

  assert.equal(pngHasAlpha(transparentLogo), true);

  for (const page of pages) {
    const html = fs.readFileSync(page.file, "utf8");
    const expectedLogo = `<div class="brand"><img class="brand-logo" src="${page.src}" alt="Manta Robotics" /></div>`;
    const brandLogoRule = html.match(/\.brand-logo\s*{([^}]*)}/);

    assert.ok(brandLogoRule);
    assert.match(brandLogoRule[1], /object-fit:\s*contain/);
    assert.doesNotMatch(brandLogoRule[1], /background|border-radius|box-shadow/);
    assert.match(html, new RegExp(expectedLogo.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  }
});

test("validateEmail accepts normal addresses and trims whitespace", () => {
  assert.equal(validateEmail(" swimmer@example.com "), true);
  assert.equal(normalizeEmail(" Swimmer@Example.COM "), "swimmer@example.com");
});

test("validateEmail rejects incomplete addresses", () => {
  assert.equal(validateEmail("swimmer"), false);
  assert.equal(validateEmail("swimmer@example"), false);
  assert.equal(validateEmail("@example.com"), false);
});

test("getMissingSurveyFields returns every unanswered required field", () => {
  const missing = getMissingSurveyFields({
    firstName: "Avery",
    lastName: "Stone",
    country: "United States",
    gender: "female",
    swimFrequency: "weekly",
    swimLocation: [],
    painPoint: ["safety"],
    featureRanking: ["route-guidance", "automatic-filming"],
    priceRange: "499-599",
  });

  assert.deepEqual(missing, ["swimLocation", "openQuestion"]);
});

test("createLeadPayload normalizes lead data for storage", () => {
  const payload = createLeadPayload(
    {
      firstName: " Avery ",
      lastName: " Stone ",
      email: " Athlete@Example.COM ",
      country: " United States ",
      gender: "female",
      swimLocation: ["pool", "ocean-bay-harbor"],
      swimFrequency: "1-2-weekly",
      painPoint: ["safety", "no-filming"],
      featureRanking: ["route-guidance", "automatic-filming", "live-pacing"],
      priceRange: "499-599",
      openQuestion: " I want safety support without carrying a bulky buoy. ",
    },
    "2026-04-28T08:00:00.000Z",
  );

  assert.deepEqual(payload, {
    firstName: "Avery",
    lastName: "Stone",
    email: "athlete@example.com",
    source: "manta-landing-page",
    submittedAt: "2026-04-28T08:00:00.000Z",
    survey: {
      country: "United States",
      gender: "female",
      swimLocation: ["pool", "ocean-bay-harbor"],
      swimFrequency: "1-2-weekly",
      painPoint: ["safety", "no-filming"],
      featureRanking: ["route-guidance", "automatic-filming", "live-pacing"],
      priceRange: "499-599",
      openQuestion: "I want safety support without carrying a bulky buoy.",
    },
  });
});

test("createLeadPayload throws when email or survey is incomplete", () => {
  assert.throws(
    () => createLeadPayload({ email: "bad", swimFrequency: "weekly" }),
    /valid email/,
  );

  assert.throws(
    () => createLeadPayload({ email: "ok@example.com", swimFrequency: "weekly" }),
    /Missing required survey fields: firstName, lastName, country, gender, swimLocation, painPoint, featureRanking, priceRange, openQuestion/,
  );
});

test("getAppTab falls back to setup metadata", () => {
  assert.equal(getAppTab("route").label, "Plan");
  assert.equal(getAppTab("clips").label, "Clips");
  assert.equal(getAppTab("unknown").label, "Setup");
});

test("getPhonePositions makes the selected app screen the front phone", () => {
  assert.deepEqual(getPhonePositions("setup"), {
    route: "right",
    setup: "front",
    live: "rearRight",
    review: "rearLeft",
    clips: "left",
  });

  assert.deepEqual(getPhonePositions("clips"), {
    route: "rearRight",
    setup: "right",
    live: "rearLeft",
    review: "left",
    clips: "front",
  });
});

test("getClockwiseRotationPath advances one phone at a time in button order", () => {
  assert.deepEqual(getClockwiseRotationPath("setup", "live"), ["route", "live"]);
  assert.deepEqual(getClockwiseRotationPath("live", "setup"), ["review", "clips", "setup"]);
  assert.deepEqual(getClockwiseRotationPath("setup", "clips"), ["route", "live", "review", "clips"]);
  assert.deepEqual(getClockwiseRotationPath("setup", "setup"), ["setup"]);
  assert.deepEqual(getClockwiseRotationPath("unknown", "review"), ["route", "live", "review"]);
});

test("getModeDetails returns mode-specific workflow steps", () => {
  assert.deepEqual(getModeDetails("capture").steps, [
    "Select capture angle",
    "Launch Manta",
    "Auto-follow and film",
    "Save highlights",
  ]);
  assert.equal(getModeDetails("missing").label, "Training Mode");
});
