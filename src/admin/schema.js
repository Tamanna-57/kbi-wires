/*
  What the admin panel shows, and how (as on the MCIL site, there are no hand-written forms:
  the panel walks this description and draws the right control for each field).

  Keys mirror the content paths marked in index.html (data-edit, data-list, ...). To make
  something new editable: mark it in index.html, then describe it here.

  Field types:
    text, textarea, image, boolean
    strings  a list of short lines (add, remove, reorder)
    list     a list of rows, each with its own fields; `fixed: true` keeps the number of rows
             (the layout is built for exactly that many), `titleKey` names each row
*/
export const SECTIONS = [
  {
    id: "hero",
    label: "Home",
    blurb: "The first screen after the opening film.",
    fields: [
      { type: "text", key: "kicker", label: "Line above the headline" },
      { type: "textarea", key: "title", label: "Headline", rows: 2 },
      { type: "textarea", key: "lede", label: "Line under the headline", rows: 3 },
      { type: "image", key: "image", label: "Background photo", help: "A wide photo, at least 1920 pixels across. It sits behind white text, so darker photos work best." },
    ],
  },
  {
    id: "about",
    label: "Company",
    blurb: "Who KBI is, and the four figures that roll into place.",
    fields: [
      { type: "textarea", key: "title", label: "Heading", rows: 2 },
      { type: "textarea", key: "body", label: "Text", rows: 4 },
      {
        type: "list",
        key: "figures",
        label: "Figures",
        titleKey: "label",
        addLabel: "Add a figure",
        help: "The layout is made for four.",
        template: { value: "", suffix: "", label: "" },
        fields: [
          { type: "text", key: "value", label: "Number", help: "Digits only, such as 45 or 2005." },
          { type: "text", key: "suffix", label: "After the number", help: "For example + (or leave empty)." },
          { type: "text", key: "label", label: "What it counts" },
        ],
      },
    ],
  },
  {
    id: "products",
    label: "Products",
    blurb: "The two product cards. Their names also appear on the home screen and above the customer lists.",
    fields: [
      { type: "text", key: "title", label: "Heading" },
      { type: "textarea", key: "intro", label: "Text under the heading", rows: 2 },
      {
        type: "list",
        key: "items",
        label: "Products",
        titleKey: "title",
        fixed: true,
        fields: [
          { type: "text", key: "title", label: "Name" },
          { type: "textarea", key: "body", label: "Description", rows: 3 },
          { type: "strings", key: "specs", label: "Features", addLabel: "Add a feature" },
          { type: "image", key: "image", label: "Photo" },
          { type: "text", key: "imageAlt", label: "Photo description", help: "Read aloud to people who can't see the photo." },
          { type: "text", key: "cta", label: "Quote link text" },
          { type: "text", key: "quoteAs", label: "Product chosen in the enquiry", help: "Must match one of the products listed under Contact." },
        ],
      },
    ],
  },
  {
    id: "process",
    label: "Process",
    blurb: "The production line the wire runs through, one stage per photo.",
    fields: [
      { type: "text", key: "title", label: "Heading" },
      { type: "textarea", key: "intro", label: "Text under the heading", rows: 2 },
      {
        type: "list",
        key: "stages",
        label: "Stages",
        titleKey: "title",
        addLabel: "Add a stage",
        template: { title: "", body: "", image: "", imageAlt: "", silver: false },
        fields: [
          { type: "text", key: "title", label: "Name" },
          { type: "textarea", key: "body", label: "Description", rows: 2 },
          { type: "image", key: "image", label: "Photo", help: "Portrait photos work best (4 × 5)." },
          { type: "text", key: "imageAlt", label: "Photo description", help: "Read aloud to people who can't see the photo." },
          { type: "boolean", key: "silver", label: "This is the zinc bath: the wire turns silver from here on" },
        ],
      },
    ],
  },
  {
    id: "customers",
    label: "Customers",
    blurb: "The two moving lists, one per product. A company in both lists lights up in both.",
    fields: [
      { type: "text", key: "title", label: "Heading" },
      { type: "textarea", key: "intro", label: "Text under the heading", rows: 2 },
      {
        type: "list",
        key: "tape",
        label: "Galvanised steel tape customers",
        titleKey: "name",
        addLabel: "Add a customer",
        template: { name: "", logo: "" },
        fields: [
          { type: "text", key: "name", label: "Company name", help: "Spell it the same way in both lists so it lights up in both." },
          { type: "image", key: "logo", label: "Logo", optional: true, help: "A square logo on white or transparent. Without one, the first letter is shown." },
        ],
      },
      {
        type: "list",
        key: "wire",
        label: "Galvanised wire and strip customers",
        titleKey: "name",
        addLabel: "Add a customer",
        template: { name: "", logo: "" },
        fields: [
          { type: "text", key: "name", label: "Company name", help: "Spell it the same way in both lists so it lights up in both." },
          { type: "image", key: "logo", label: "Logo", optional: true, help: "A square logo on white or transparent. Without one, the first letter is shown." },
        ],
      },
    ],
  },
  {
    id: "quality",
    label: "Quality",
    blurb: "The lab checks, on the dark panel.",
    fields: [
      { type: "text", key: "title", label: "Heading" },
      { type: "textarea", key: "body", label: "Text", rows: 2 },
      { type: "strings", key: "checks", label: "Checks", addLabel: "Add a check" },
      { type: "image", key: "image", label: "Photo" },
      { type: "text", key: "imageAlt", label: "Photo description", help: "Read aloud to people who can't see the photo." },
    ],
  },
  {
    id: "contact",
    label: "Contact",
    blurb: "How buyers reach the Alwar sales team. Enquiries are emailed to the address here.",
    fields: [
      { type: "text", key: "title", label: "Heading" },
      { type: "text", key: "phone", label: "Sales phone" },
      { type: "text", key: "email", label: "Sales email", help: "Enquiries from the form are addressed to this email." },
      { type: "textarea", key: "address", label: "Plant address", rows: 2, help: "Also used for the Get directions link." },
      { type: "text", key: "company", label: "Company name in the footer" },
      {
        type: "list",
        key: "products",
        label: "Products in the enquiry form",
        titleKey: "name",
        addLabel: "Add a product",
        template: { name: "", hint: "" },
        fields: [
          { type: "text", key: "name", label: "Product", help: "Written in lower case: it sits inside the sentence “We need …”." },
          { type: "text", key: "hint", label: "Size hint", help: "Shown in the size blank, for example 0.5 × 35 mm." },
        ],
      },
    ],
  },
  {
    id: "opening",
    label: "Opening film",
    blurb: "The names that pop up on the machines in the 3D opening, in order along the line.",
    fields: [{ type: "strings", key: "stages", label: "Stage names", fixed: true }],
  },
  {
    id: "seo",
    label: "Search and sharing",
    blurb: "How the site appears in browser tabs, search results and shared links.",
    fields: [
      { type: "text", key: "title", label: "Page title" },
      { type: "textarea", key: "description", label: "Description", rows: 3 },
    ],
  },
];
