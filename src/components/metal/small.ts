// Written by scripts/stills.mjs. Each domain's shape, small, in both lights.
import type { DomainSlug } from "@/lib/content";
import administrationDark from "./stills/small-administration-dark.webp";
import administrationLight from "./stills/small-administration-light.webp";
import aiMlDark from "./stills/small-ai-ml-dark.webp";
import aiMlLight from "./stills/small-ai-ml-light.webp";
import appDark from "./stills/small-app-dark.webp";
import appLight from "./stills/small-app-light.webp";
import blockchainDark from "./stills/small-blockchain-dark.webp";
import blockchainLight from "./stills/small-blockchain-light.webp";
import broadcastingDark from "./stills/small-broadcasting-dark.webp";
import broadcastingLight from "./stills/small-broadcasting-light.webp";
import cloudDevopsDark from "./stills/small-cloud-devops-dark.webp";
import cloudDevopsLight from "./stills/small-cloud-devops-light.webp";
import competitiveProgrammingDark from "./stills/small-competitive-programming-dark.webp";
import competitiveProgrammingLight from "./stills/small-competitive-programming-light.webp";
import cyberSecurityDark from "./stills/small-cyber-security-dark.webp";
import cyberSecurityLight from "./stills/small-cyber-security-light.webp";
import gameDark from "./stills/small-game-dark.webp";
import gameLight from "./stills/small-game-light.webp";
import marketingDark from "./stills/small-marketing-dark.webp";
import marketingLight from "./stills/small-marketing-light.webp";
import socialMediaDark from "./stills/small-social-media-dark.webp";
import socialMediaLight from "./stills/small-social-media-light.webp";
import sponsorshipsDark from "./stills/small-sponsorships-dark.webp";
import sponsorshipsLight from "./stills/small-sponsorships-light.webp";
import systemsDark from "./stills/small-systems-dark.webp";
import systemsLight from "./stills/small-systems-light.webp";
import uiUxDark from "./stills/small-ui-ux-dark.webp";
import uiUxLight from "./stills/small-ui-ux-light.webp";
import webDark from "./stills/small-web-dark.webp";
import webLight from "./stills/small-web-light.webp";

export const smallStills: Record<DomainSlug, { dark: typeof webDark; light: typeof webDark }> = {
  "administration": { dark: administrationDark, light: administrationLight },
  "ai-ml": { dark: aiMlDark, light: aiMlLight },
  "app": { dark: appDark, light: appLight },
  "blockchain": { dark: blockchainDark, light: blockchainLight },
  "broadcasting": { dark: broadcastingDark, light: broadcastingLight },
  "cloud-devops": { dark: cloudDevopsDark, light: cloudDevopsLight },
  "competitive-programming": { dark: competitiveProgrammingDark, light: competitiveProgrammingLight },
  "cyber-security": { dark: cyberSecurityDark, light: cyberSecurityLight },
  "game": { dark: gameDark, light: gameLight },
  "marketing": { dark: marketingDark, light: marketingLight },
  "social-media": { dark: socialMediaDark, light: socialMediaLight },
  "sponsorships": { dark: sponsorshipsDark, light: sponsorshipsLight },
  "systems": { dark: systemsDark, light: systemsLight },
  "ui-ux": { dark: uiUxDark, light: uiUxLight },
  "web": { dark: webDark, light: webLight },
};
