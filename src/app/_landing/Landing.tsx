'use client'

/* eslint-disable @next/next/no-img-element -- static, pre-sized WebP screenshots */
import { useEffect, useRef, useState } from 'react'
import { motion, useInView, useReducedMotion } from 'framer-motion'
import { ArrowRight, Check, Github, Mail, Play, Hash, Ticket, X } from 'lucide-react'
import { CRITERIA, LINKS, SOURCES, STEPS, TOOLS, type Part } from './content'
import './landing.css'

const EASE = [0.2, 0.7, 0.2, 1] as const

function Wordmark() {
  return (
    <span className="cl-wordmark">
      <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden>
        <path d="M20.5 12a8.5 8.5 0 1 1-3.2-6.64" fill="none" strokeWidth="2.6" strokeLinecap="round" />
        <path d="M8.5 12.2l2.6 2.6 6.4-6.6" fill="none" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" className="cl-wordmark__tick" />
      </svg>
      closer
    </span>
  )
}

function Nav() {
  return (
    <header className="cl-nav">
      <div className="cl-wrap cl-nav__inner">
        <a href="#top" aria-label="Closer home"><Wordmark /></a>
        <nav aria-label="Sections" className="cl-nav__links">
          <a href="#how">How it works</a>
          <a href="#editor">In your editor</a>
          <a href="#proof">Proof</a>
          <a href={LINKS.repo}>GitHub</a>
        </nav>
        <div className="cl-nav__cta">
          <a href="/sign-in" className="cl-link">Sign in</a>
          <a href="/sign-up" className="cl-btn cl-btn--small">Start free</a>
        </div>
      </div>
    </header>
  )
}

const ICON = { Gmail: Mail, Slack: Hash, Jira: Ticket }

function Message({ parts, lit }: { parts: Part[]; lit: boolean }) {
  return (
    <p className="cl-src__body">
      {parts.map((p, i) => (typeof p === 'string' ? <span key={i}>{p}</span> : <mark key={i} className={lit ? 'is-lit' : ''}>{p.q}</mark>))}
    </p>
  )
}

/* ---------------- Hero: three messages become one brief ---------------- */

function HeroStage() {
  const reduce = useReducedMotion()
  const ref = useRef<HTMLDivElement>(null)
  const inView = useInView(ref, { once: true })
  // 0 sources · 1 quotes lit · 2 brief · 3..7 ticks · 8 sent
  const [stage, setStage] = useState(reduce ? 8 : 0)

  useEffect(() => {
    if (!inView || reduce) return
    const times = [500, 1300, 2300, 2800, 3300, 3800, 4300, 5100]
    const ids = times.map((t, i) => setTimeout(() => setStage(i + 1), t))
    return () => ids.forEach(clearTimeout)
  }, [inView, reduce])

  const met = CRITERIA.filter((c, i) => c.met && stage >= 3 + i).length
  return (
    <div ref={ref} className="cl-stage">
      <ol className="cl-srcs" aria-label="Where the request arrived">
        {SOURCES.map((s, i) => {
          const Icon = ICON[s.app]
          return (
            <motion.li
              key={s.app}
              className={`cl-src cl-src--${s.app.toLowerCase()}`}
              initial={reduce ? false : { opacity: 0, x: -16 }}
              animate={inView ? { opacity: 1, x: 0 } : undefined}
              transition={{ duration: 0.5, delay: reduce ? 0 : i * 0.15, ease: EASE }}
            >
              <div className="cl-src__head">
                <Icon size={15} aria-hidden />
                <span className="cl-src__app">{s.app}</span>
                <span className="cl-src__from">{s.from}</span>
              </div>
              <p className="cl-src__title">{s.title}</p>
              <Message parts={s.body} lit={stage >= 1} />
            </motion.li>
          )
        })}
      </ol>

      <motion.article
        className="cl-brief"
        aria-label="The brief Closer writes"
        initial={reduce ? false : { opacity: 0, y: 18 }}
        animate={stage >= 2 ? { opacity: 1, y: 0 } : undefined}
        transition={{ duration: 0.6, ease: EASE }}
      >
        <header className="cl-brief__head">
          <div>
            <p className="cl-brief__title">Configure launch date to Jan 9</p>
            <p className="cl-brief__by">Requested by Priya Shah · from Gmail, Slack and Jira</p>
          </div>
          <span className="cl-tag">KAN-1</span>
        </header>
        <p className="cl-brief__label">
          Done when <span>{met} of {CRITERIA.length} met</span>
        </p>
        <ul className="cl-crit">
          {CRITERIA.map((c, i) => {
            const shown = stage >= 3 + i
            return (
              <li key={c.point} className={shown ? (c.met ? 'is-met' : 'is-open') : ''}>
                <span className="cl-crit__mark" aria-hidden>{shown ? (c.met ? <Check size={14} strokeWidth={3} /> : <X size={14} strokeWidth={3} />) : null}</span>
                <span className="cl-crit__point">{c.point}</span>
                <q className="cl-crit__quote">{c.quote}</q>
                {shown && <span className="cl-crit__ev">{c.evidence}</span>}
              </li>
            )
          })}
        </ul>
        <motion.footer
          className="cl-brief__sent"
          initial={reduce ? false : { opacity: 0, y: 8 }}
          animate={stage >= 8 ? { opacity: 1, y: 0 } : undefined}
          transition={{ duration: 0.5, ease: EASE }}
        >
          <span>Sent after you confirmed</span>
          <strong>PR #2 opened · KAN-1 → In Review · Reply in Priya&apos;s thread</strong>
        </motion.footer>
      </motion.article>
    </div>
  )
}

function Hero() {
  const reduce = useReducedMotion()
  return (
    <section id="top" className="cl-hero" aria-labelledby="hero-title">
      <div className="cl-wrap">
        <p className="cl-kicker">For whoever people ask</p>
        <h1 id="hero-title" className="cl-display cl-hero__title">
          <motion.span
            className="cl-hero__line"
            initial={reduce ? false : { opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, ease: EASE }}
          >
            From <span className="cl-quote">&ldquo;can you&hellip;?&rdquo;</span>
          </motion.span>
          <motion.span
            className="cl-hero__line"
            initial={reduce ? false : { opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.1, ease: EASE }}
          >
            to done.
          </motion.span>
        </h1>
        <div className="cl-hero__foot">
          <p className="cl-lede">
            Closer catches what people ask you for in Gmail, Slack and Jira, turns it into one brief that quotes them,
            checks your work against it, and tells them when it&apos;s done.
          </p>
          <div className="cl-ctas">
            <a href="/sign-up" className="cl-btn">Catch your requests <ArrowRight size={18} aria-hidden /></a>
            <a href={LINKS.film} className="cl-btn cl-btn--ghost"><Play size={16} aria-hidden /> Watch the 90-second film</a>
          </div>
        </div>
      </div>
      <div className="cl-wrap">
        <HeroStage />
      </div>
    </section>
  )
}

/* ---------------- Problem ---------------- */

function Problem() {
  return (
    <section className="cl-section" aria-labelledby="problem-title">
      <div className="cl-wrap">
        <div className="cl-head">
          <h2 id="problem-title" className="cl-display cl-h2">One request. Four apps. Nobody has the whole picture.</h2>
          <p className="cl-body">
            The email has the date. The Slack follow-up has the banner. The ticket has half of it, and the calendar is
            full of meetings about it. You build from the ticket, miss the detail in Slack, and three days later
            someone asks whether it&apos;s done.
          </p>
        </div>
        <figure className="cl-figure">
          <img src="/landing/closer-the-problem.webp" alt="The same request in Gmail, Slack, Jira still in To Do, and the calendar" width={1400} height={842} loading="lazy" />
          <figcaption>The real request from the demo: Gmail, Slack, Jira and Calendar.</figcaption>
        </figure>
      </div>
    </section>
  )
}

/* ---------------- Five steps ---------------- */

function Steps() {
  return (
    <section id="how" className="cl-section" aria-labelledby="steps-title">
      <div className="cl-wrap">
        <div className="cl-head">
          <h2 id="steps-title" className="cl-display cl-h2">Five steps, one brief the whole way.</h2>
        </div>
        <ol className="cl-steps">
          {STEPS.map((s) => (
            <li key={s.n} className="cl-step">
              <div className="cl-step__copy">
                <span className="cl-step__n">{s.n}</span>
                <h3>{s.title}</h3>
                <p>{s.text}</p>
              </div>
              <div className="cl-step__shot">
                <img src={s.img} alt={s.alt} width={s.w} height={s.h} loading="lazy" />
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}

/* ---------------- Rules ---------------- */

function Rules() {
  return (
    <section className="cl-section cl-rules" aria-labelledby="rules-title">
      <div className="cl-wrap">
        <h2 id="rules-title" className="cl-sr">What Closer will not do</h2>
        <div className="cl-rule">
          <p className="cl-rule__big"><mark className="is-lit">Quotes,</mark> not guesses.</p>
          <p className="cl-rule__text">Every Done-when point carries the requester&apos;s own words, checked against the message they came from.</p>
        </div>
        <div className="cl-rule">
          <p className="cl-rule__big">Ticks need <span className="cl-ev">evidence.</span></p>
          <p className="cl-rule__text">A point is met only when the diff or the test output shows it. &ldquo;4 of 5&rdquo; means four points had proof.</p>
        </div>
        <div className="cl-rule">
          <p className="cl-rule__big">Nothing is sent without you.</p>
          <p className="cl-rule__text">Pull requests, ticket moves and replies are drafts until you confirm, in the app or with <code>confirm: true</code>.</p>
        </div>
      </div>
    </section>
  )
}

/* ---------------- Editor ---------------- */

function Editor() {
  return (
    <section id="editor" className="cl-section cl-pitch" aria-labelledby="editor-title">
      <div className="cl-wrap cl-editor">
        <div>
          <p className="cl-kicker cl-kicker--pitch">In your editor</p>
          <h2 id="editor-title" className="cl-display cl-h2">Your AI, on the same page.</h2>
          <p className="cl-body cl-body--pitch">
            Closer&apos;s MCP server gives Claude Code, VS Code or Cursor the brief you see in Closer. One token, six tools,
            and the diff never leaves your machine until you ask Closer to check it.
          </p>
          <pre className="cl-code" aria-label="Add Closer to Claude Code">
            <code>
              <span className="cl-code__dim">$</span> claude mcp add commando \{'\n'}
              {'    '}--env COMMANDO_URL=https://your-closer \{'\n'}
              {'    '}--env COMMANDO_TOKEN=cmd_••••{'\n'}
              {'    '}-- node closer/mcp-server/dist/index.js
            </code>
          </pre>
          <a href={LINKS.editor} className="cl-link cl-link--pitch">Editor setup guide <ArrowRight size={16} aria-hidden /></a>
        </div>
        <dl className="cl-tools">
          {TOOLS.map(([t, d]) => (
            <div key={t}>
              <dt><code>{t}</code></dt>
              <dd>{d}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  )
}

/* ---------------- Proof ---------------- */

function Proof() {
  const items = [
    ['/landing/proof-github-pr.webp', 'GitHub', 'The pull request carries Priya’s checklist.', 'GitHub pull request #2 with the Done-when checklist', 960, 900, 'top left'],
    ['/landing/proof-jira-in-review.webp', 'Jira', 'KAN-1 moved to In Review, with the PR link.', 'Jira ticket KAN-1 in In Review with a comment linking the pull request', 1280, 702, 'top right'],
    ['/landing/proof-slack-thread.webp', 'Slack', 'Priya hears back in her own thread.', 'Slack thread with the reply to Priya and the pull request link', 1400, 750, 'top right'],
  ] as const
  return (
    <section id="proof" className="cl-section" aria-labelledby="proof-title">
      <div className="cl-wrap">
        <div className="cl-head">
          <h2 id="proof-title" className="cl-display cl-h2">It happened, in real accounts.</h2>
          <p className="cl-body">The demo ran on real GitHub, Jira and Slack test accounts. This is what landed after one confirm.</p>
        </div>
        <ul className="cl-proof">
          {items.map(([src, app, text, alt, w, h, pos]) => (
            <li key={app}>
              <img src={src} alt={alt} width={w} height={h} loading="lazy" style={{ objectPosition: pos }} />
              <p><strong>{app}</strong> {text}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

/* ---------------- Closing ---------------- */

function Closing() {
  return (
    <section className="cl-closing" aria-labelledby="closing-title">
      <div className="cl-wrap">
        <h2 id="closing-title" className="cl-display cl-closing__title">
          Close the loop on the next <span className="cl-quote">&ldquo;can you&hellip;?&rdquo;</span>
        </h2>
        <div className="cl-ctas">
          <a href="/sign-up" className="cl-btn">Start free <ArrowRight size={18} aria-hidden /></a>
          <a href={LINKS.repo} className="cl-btn cl-btn--ghost"><Github size={16} aria-hidden /> Read the code</a>
        </div>
        <ul className="cl-closing__checks">
          <li><Check size={16} aria-hidden /> Gmail, Slack, Jira, GitHub</li>
          <li><Check size={16} aria-hidden /> Any MCP editor</li>
          <li><Check size={16} aria-hidden /> Open source</li>
        </ul>
      </div>
    </section>
  )
}

function Footer() {
  return (
    <footer className="cl-footer">
      <div className="cl-wrap cl-footer__inner">
        <Wordmark />
        <nav aria-label="Footer">
          <a href={LINKS.docs}>Docs</a>
          <a href={LINKS.film}>Demo film</a>
          <a href={LINKS.repo}>GitHub</a>
          <a href="/privacy">Privacy</a>
          <a href="/terms">Terms</a>
        </nav>
        <p>Sister project: <a href={LINKS.cadence}>Cadence</a>, your day, already read.</p>
      </div>
    </footer>
  )
}

export default function Landing({ fontClass }: { fontClass: string }) {
  return (
    <div className={`cl ${fontClass}`}>
      <a href="#main" className="cl-skip">Skip to content</a>
      <Nav />
      <main id="main">
        <Hero />
        <Problem />
        <Steps />
        <Rules />
        <Editor />
        <Proof />
        <Closing />
      </main>
      <Footer />
    </div>
  )
}
