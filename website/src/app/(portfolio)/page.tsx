import { Hero } from "@/components/sections/Hero";
import { Credits } from "@/components/sections/Credits";
import { Work } from "@/components/sections/Work";
import { Reach } from "@/components/sections/Reach";
import { Practice } from "@/components/sections/Practice";
import { Profile } from "@/components/sections/Profile";
import { Contact } from "@/components/sections/Contact";

/**
 * Home — one scroll, in the order a hiring conversation actually goes:
 * who he is, who he's done it for, the work itself, the audience that
 * comes with it, what he does, who he is on paper, how to reach him.
 */
export default function Home() {
  return (
    <>
      <Hero />
      <Credits />
      <Work />
      <Reach />
      <Practice />
      <Profile />
      <Contact />
    </>
  );
}
