import { useState } from "react";
import {
  Calendar,
  Check,
  CloudSun,
  Code2,
  Copy,
  ExternalLink,
  Mail,
  MapPin,
  MessageCircle,
  Navigation,
  Play,
  Send,
} from "lucide-react";
import type { ActionCard } from "../types";
import MapsMiniCard from "./MapsMiniCard";

interface RichCardProps {
  card: ActionCard;
  compact?: boolean;
}

export default function RichCard({ card, compact = false }: RichCardProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    const textToCopy = card.content || card.subtitle || card.title;
    if (!textToCopy) return;
    try {
      await navigator.clipboard.writeText(textToCopy);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard blocked
    }
  };

  const renderIcon = () => {
    if (card.type === "maps") {
      return <MapPin size={15} className="text-cyan-300 shrink-0" />;
    }
    if (card.type === "weather") {
      return <CloudSun size={15} className="text-amber-300 shrink-0" />;
    }
    if (card.type === "youtube") {
      return <Play size={15} className="text-rose-400 shrink-0" />;
    }
    if (card.type === "workspace") {
      return <Calendar size={15} className="text-cyan-300 shrink-0" />;
    }
    if (card.channel === "whatsapp") {
      return <MessageCircle size={15} className="text-emerald-300 shrink-0" />;
    }
    if (card.channel === "email") {
      return <Mail size={15} className="text-sky-300 shrink-0" />;
    }
    return <Code2 size={15} className="text-violet-300 shrink-0" />;
  };

  const getSendHref = (): string | undefined => {
    if (card.url && /^https?:\/\//i.test(card.url)) return card.url;
    if (card.type === "draft" && card.channel === "whatsapp" && card.content) {
      const phone = (card.recipient || "").replace(/[^\d+]/g, "");
      return `https://web.whatsapp.com/send?phone=${encodeURIComponent(
        phone
      )}&text=${encodeURIComponent(card.content)}`;
    }
    if (card.type === "draft" && card.channel === "email" && card.content) {
      const to = card.recipient || "";
      return `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(
        to
      )}&su=${encodeURIComponent(card.title)}&body=${encodeURIComponent(
        card.content
      )}`;
    }
    return undefined;
  };

  const sendHref = getSendHref();

  return (
    <div
      className={`rounded-xl border border-white/12 bg-[#0a111a]/95 text-left shadow-lg overflow-hidden ${
        compact ? "p-2.5 text-xs" : "p-3 text-xs md:text-sm"
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          {renderIcon()}
          <div className="min-w-0">
            <p className="font-semibold text-white truncate">{card.title}</p>
            {card.subtitle && (
              <p className="text-[11px] text-white/55 truncate">{card.subtitle}</p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {(card.content || card.type === "draft") && (
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-white/5 hover:bg-white/12 border border-white/10 text-[11px] text-white/80 transition-colors"
              title="Copy content"
            >
              {copied ? (
                <>
                  <Check size={11} className="text-emerald-300" />
                  <span className="text-emerald-300">Copied</span>
                </>
              ) : (
                <>
                  <Copy size={11} />
                  <span>Copy</span>
                </>
              )}
            </button>
          )}
          {sendHref && !card.mapData && (
            <a
              href={sendHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/40 text-[11px] font-medium text-cyan-200 transition-colors"
            >
              {card.channel === "whatsapp" || card.channel === "email" ? (
                <>
                  <Send size={11} />
                  <span>Send</span>
                </>
              ) : card.type === "maps" ? (
                <>
                  <Navigation size={11} />
                  <span>Directions</span>
                </>
              ) : (
                <>
                  <ExternalLink size={11} />
                  <span>Open</span>
                </>
              )}
            </a>
          )}
        </div>
      </div>

      {card.mapData && <MapsMiniCard mapData={card.mapData} compact={compact} />}

      {card.content && (
        <div
          className={`mt-2 rounded-lg border border-white/[0.08] bg-black/45 px-2.5 py-2 text-white/85 whitespace-pre-wrap break-words ${
            card.channel === "code" ? "font-mono text-[11px] leading-relaxed" : "text-xs leading-relaxed"
          } ${compact ? "max-h-28 overflow-y-auto" : "max-h-52 overflow-y-auto"}`}
        >
          {card.content}
        </div>
      )}
    </div>
  );
}
