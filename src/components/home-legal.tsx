import { Mail } from "lucide-react";
import { Modal } from "@/components/ui-kit";

export type LegalPage = "about" | "contact" | "privacy" | "terms" | "refund" | "cancellation" | "pricing";

export const legalPageLabels: Record<LegalPage, string> = {
  about: "About Us",
  contact: "Contact Us",
  privacy: "Privacy Policy",
  terms: "Terms and Conditions",
  refund: "Refund Policy",
  cancellation: "Cancellation Policy",
  pricing: "Pricing Policy",
};

const content: Record<LegalPage, { intro?: string; points: string[] }> = {
  about: {
    intro: "Daily WhatsApp Challenge is a verified digital engagement network connecting registered earners with local and regional business promotions. We provide businesses with authentic WhatsApp status visibility while offering verified earners transparent micro-task rewards for completed promotions. All activity is monitored with automated verification safeguards to ensure fair participation and reliable payouts.",
    points: [],
  },
  contact: {
    intro: "For account inquiries, submission questions, business packages, or technical assistance, reach our support desk.",
    points: [
      "WhatsApp Support: Available via our official admin WhatsApp support line during working hours.",
      "Please include your registered name, username, and registered WhatsApp number in all support requests for faster resolution.",
    ],
  },
  privacy: {
    intro: "Daily WhatsApp Challenge values your personal privacy.",
    points: [
      "Data Storage: All account data, profiles, and assignment records are stored on our cloud database hosted on Supabase, protected with encrypted HTTPS connections and secure database access controls.",
      "Data Collected: We collect basic profile information (name, district, WhatsApp phone number, and UPI ID for payouts) solely to operate task assignments and process payments.",
      "Screenshots & Media: Proof screenshots submitted by earners are processed locally on-device for verification and are not stored permanently on external servers.",
      "Data Sharing: We never sell, rent, or distribute your personal details or contact numbers to third-party marketers.",
    ],
  },
  terms: {
    points: [
      "General Use: By accessing or using Daily WhatsApp Challenge, you agree to comply with all platform rules, submission criteria, and community guidelines.",
      "Registration Terms: Detailed terms accepted during earner registration (including task verification windows, proof accuracy, anti-fraud rules, and wallet terms) and business campaign agreements remain legally binding and in full effect.",
      "Account Integrity: Multi-accounting, submitting falsified status proofs, tampering with screenshots, or using unauthorized automation will result in immediate disqualification and account termination.",
    ],
  },
  refund: {
    points: [
      "General Rule: Due to the instant, digital nature of business promotional campaigns, wallet top-ups, and sponsored task unlocks, all fees and payments are strictly non-refundable.",
      "Rare Exceptions: In rare cases involving documented technical errors or double-billing, refund requests may be submitted within 48 hours of the transaction. Decisions made by the administration are final.",
    ],
  },
  cancellation: {
    points: [
      "Task Assignments: Once a task is assigned to an earner, it cannot be cancelled or swapped. Earners must complete the assigned task within the specified submission window.",
      "Business Campaigns: Active or approved business campaigns cannot be cancelled once distribution to earners has commenced.",
    ],
  },
  pricing: {
    points: [
      "Task payouts, package pricing, unlock fees, and promotional rates displayed on Daily WhatsApp Challenge are dynamic and subject to change at any time without prior notice.",
      "All payouts and fees are denominated and settled in Indian Rupees (₹).",
    ],
  },
};

export function LegalModal({ page, onClose }: { page: LegalPage; onClose: () => void }) {
  const pageContent = content[page];
  return (
    <Modal title={legalPageLabels[page]} onClose={onClose} size="lg">
      <div className="max-h-[65vh] space-y-4 overflow-y-auto pr-1 text-sm leading-7 text-muted-foreground">
        {pageContent.intro && <p>{pageContent.intro}</p>}
        {page === "contact" && (
          <a href="mailto:customersupportdwc@gmail.com" className="inline-flex items-center gap-2 rounded-xl border border-primary/30 bg-primary/10 px-4 py-3 font-semibold text-primary transition hover:bg-primary/15">
            <Mail className="h-4 w-4" /> customersupportdwc@gmail.com
          </a>
        )}
        {pageContent.points.length > 0 && (
          <ul className="space-y-3">
            {pageContent.points.map((point) => <li key={point} className="rounded-2xl border border-border bg-background/40 p-4">{point}</li>)}
          </ul>
        )}
        {page === "refund" && (
          <a href="mailto:customersupportdwc@gmail.com" className="inline-flex items-center gap-2 font-semibold text-primary hover:underline">
            <Mail className="h-4 w-4" /> customersupportdwc@gmail.com
          </a>
        )}
      </div>
    </Modal>
  );
}
