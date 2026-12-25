export const screens = {
  home: "Home",
  work: "Selected Work",
  project: "Project",
  about: "About Rahul",
  courses: "Courses",
  course: "Course",
  contact: "Contact",
  privacy: "Privacy Policy",
  terms: "Terms of Use",
  refund: "Refund Policy",
  accessibility: "Accessibility",
  auth: "Sign in",
  account: "Account",
  dashboard: "My library",
  lesson: "Lesson",
  checkout: "Order review",
  return: "Payment status",
  orders: "Order history",
  admin: "Course studio",
  operations: "Operations",
  launch: "Prelaunch",
} as const;
export type DemoScreen = keyof typeof screens;
export const demoScreens = Object.keys(screens) as DemoScreen[];

export const demoUrl = (screen: DemoScreen) =>
  "/academy/demo" + (screen === "home" ? "" : "/" + screen);
