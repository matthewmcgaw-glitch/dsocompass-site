// netlify/functions/submission-created.js
// Netlify runs a function with this exact name on every form submission for the site.
// It subscribes the submitter to the DSO Compass Download in Beehiiv.
// Requires two environment variables on the Netlify site:
//   BEEHIIV_API_KEY          - from Beehiiv Settings > Integrations > API
//   BEEHIIV_PUBLICATION_ID   - pub_50799709-37f9-425c-a3d3-4ccf0a352187

exports.handler = async (event) => {
  try {
    const { payload } = JSON.parse(event.body);
    const data = (payload && payload.data) || {};

    // Find fields regardless of what the form inputs are named
    const find = (patterns) => {
      for (const [key, value] of Object.entries(data)) {
        const k = key.toLowerCase().replace(/[^a-z]/g, "");
        if (value && patterns.some((p) => k.includes(p))) return String(value).trim();
      }
      return undefined;
    };

    const email = find(["email"]);
    if (!email) {
      console.log("No email field found; skipping", Object.keys(data));
      return { statusCode: 200, body: "skipped" };
    }

    // Respect the interest checkboxes: if the form has an "interest" field,
    // only subscribe when the newsletter option was checked.
    const interestKey = Object.keys(data).find((k) => k.toLowerCase().includes("interest"));
    if (interestKey) {
      const v = data[interestKey];
      const interests = (Array.isArray(v) ? v.join(",") : String(v || "")).toLowerCase();
      if (!interests.includes("newsletter") && !interests.includes("download")) {
        console.log("Newsletter not requested; skipping subscribe for", email);
        return { statusCode: 200, body: "skipped - no newsletter opt-in" };
      }
    }

    const customFields = [];
    const name = find(["name"]);
    const company = find(["company"]);
    const role = find(["iama", "role"]);
    if (name) customFields.push({ name: "Name", value: name });
    if (company) customFields.push({ name: "Company", value: company });
    if (role) customFields.push({ name: "Role Type", value: role });

    const res = await fetch(
      `https://api.beehiiv.com/v2/publications/${process.env.BEEHIIV_PUBLICATION_ID}/subscriptions`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${process.env.BEEHIIV_API_KEY}`,
        },
        body: JSON.stringify({
          email,
          reactivate_existing: true,
          send_welcome_email: false,
          utm_source: (payload && payload.site_url) || "website",
          utm_medium: "site_form",
          utm_campaign: (payload && payload.form_name) || "contact",
          custom_fields: customFields,
          automation_ids: ["aut_98ec2a31-4bf7-4d48-a64c-6055db9ff778"],
        }),
      }
    );

    const body = await res.text();
    if (!res.ok) console.error("Beehiiv error", res.status, body);
    else console.log("Subscribed", email);

    // Always 200 so Netlify doesn't flag the submission as failed
    return { statusCode: 200, body: "ok" };
  } catch (err) {
    console.error(err);
    return { statusCode: 200, body: "error logged" };
  }
};
