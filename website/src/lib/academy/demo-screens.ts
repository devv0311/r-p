export const demoScreens=["home","course","checkout","dashboard","lesson","admin","auth","return","launch","account"] as const;
export type DemoScreen=typeof demoScreens[number];
