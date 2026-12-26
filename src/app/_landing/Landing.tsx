'use client'

/* eslint-disable @next/next/no-img-element -- static, pre-sized WebP screenshots */
import { useEffect, useRef, useState } from 'react'
import { motion, useInView, useReducedMotion } from 'framer-motion'
import { ArrowRight, Check, Github, Minus, Play, X } from 'lucide-react'
import { AGENTS, LINKS, PLANS, PROMISE, ROLES, STEPS, type Stance } from './content'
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
          <a href="#roles">For every role</a>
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

/** Cumulative "finished by" curve; x = day index, y = probability. */
function Curve({ marker }: { marker: number }) {
  const pts = Array.from({ length: 41 }, (_, i) => {
    const x = i / 40
    const y = 1 / (1 + Math.exp(-(x - 0.52) * 11))
    return [20 + x * 520, 150 - y * 130]
  })
  const d = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ')
  const promisedX = 20 + 0.5 * 520
  const safeX = 20 + 0.68 * 520
  return (
    <svg viewBox="0 0 560 175" className="cl-curve" role="img" aria-label={`Chance of finishing by each date: ${PROMISE.date} ${marker}%, ${PROMISE.safe} ${PROMISE.safeOdds}%`}>
      <line x1="20" y1="150" x2="540" y2="150" className="cl-curve__axis" />
      <path d={d} className="cl-curve__line" />
      <line x1={promisedX} y1="20" x2={promisedX} y2="150" className={`cl-curve__mark ${marker >= 80 ? 'is-safe' : 'is-risk'}`} />
      <text x={promisedX} y="168" textAnchor="middle" className="cl-curve__label">{PROMISE.date} promised</text>
      <line x1={safeX} y1="20" x2={safeX} y2="150" className="cl-curve__mark is-safe" />
      <text x={safeX} y="168" textAnchor="middle" className="cl-curve__label">{PROMISE.safe} safe</text>
    </svg>
  )
}

const STANCE: Record<Stance, { label: string; Icon: typeof Check }> = {
  backs: { label: 'Backs the pick', Icon: Check },
  neutral: { label: 'Neutral', Icon: Minus },
  objects: { label: 'Objects', Icon: X },
}

function PromiseCheck() {
  const reduce = useReducedMotion()
  const ref = useRef<HTMLDivElement>(null)
  const inView = useInView(ref, { once: true })
  // 0 start · 1 odds shown · 2..5 agents · 6 recommendation · 7 approved
  const [stage, setStage] = useState(reduce ? 7 : 0)
  const [odds, setOdds] = useState(reduce ? PROMISE.after : 0)

  useEffect(() => {
    if (!inView || reduce) return
    const times = [400, 1700, 2200, 2700, 3200, 3900, 5600]
    const ids = times.map((t, i) => setTimeout(() => setStage(i + 1), t))
    return () => ids.forEach(clearTimeout)
  }, [inView, reduce])

  useEffect(() => {
    if (reduce) return
    const target = stage >= 7 ? PROMISE.after : stage >= 1 ? PROMISE.before : 0
    let raf = 0
    const from = odds
    const t0 = performance.now()
    const tick = (t: number) => {
      const p = Math.min(1, (t - t0) / 900)
      setOdds(Math.round(from + (target - from) * (1 - Math.pow(1 - p, 3))))
      if (p < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage, reduce])

  const safe = odds >= 80
  return (
    <div ref={ref} className="cl-check">
      <div className="cl-check__forecast">
        <p className="cl-check__label">Web app launch · {PROMISE.left} tickets left · {PROMISE.pace}</p>
        <p className="cl-check__headline">
          {PROMISE.date} has a <span className={safe ? 'cl-odds is-safe' : 'cl-odds is-risk'}>{odds}%</span> chance.
        </p>
        <p className="cl-check__sub">
          {stage >= 7 ? 'Plan approved. The forecast reran on the same 10,000 futures.' : `Safe date: ${PROMISE.safe} (${PROMISE.safeOdds}%). 10,000 possible futures from this team’s real pace.`}
        </p>
        <Curve marker={odds} />
      </div>
      <div className="cl-check__agents">
        <p className="cl-check__label">Agents check every plan</p>
        <ul className="cl-agents">
          {AGENTS.map((a, i) => {
            const S = STANCE[a.stance]
            const shown = stage >= 2 + i
            return (
              <motion.li
                key={a.name}
                className={`cl-agent cl-agent--${a.stance}`}
                initial={reduce ? false : { opacity: 0, x: 12 }}
                animate={shown ? { opacity: 1, x: 0 } : undefined}
                transition={{ duration: 0.4, ease: EASE }}
              >
                <div className="cl-agent__head">
                  <strong>{a.name}</strong>
                  <span className="cl-agent__stance"><S.Icon size={13} strokeWidth={3} aria-hidden /> {S.label}</span>
                </div>
                <p>{a.says}</p>
              </motion.li>
            )
          })}
        </ul>
        <motion.div
          className={`cl-reco ${stage >= 7 ? 'is-approved' : ''}`}
          initial={reduce ? false : { opacity: 0, y: 10 }}
          animate={stage >= 6 ? { opacity: 1, y: 0 } : undefined}
          transition={{ duration: 0.45, ease: EASE }}
        >
          <div>
            <p className="cl-reco__label">{stage >= 7 ? 'Approved' : 'Arbiter recommends · 3 agree, 1 objects'}</p>
            <p className="cl-reco__plan">Move 18 low-priority tickets</p>
            <p className="cl-reco__nums">89% for {PROMISE.date} · saves $22.2k</p>
          </div>
          <span className="cl-reco__btn">{stage >= 7 ? <><Check size={15} strokeWidth={3} aria-hidden /> Approved</> : 'Approve'}</span>
        </motion.div>
      </div>
    </div>
  )
}

function Hero() {
  const reduce = useReducedMotion()
  return (
    <section id="top" className="cl-hero" aria-labelledby="hero-title">
      <div className="cl-wrap">
        <p className="cl-kicker">For teams that promised a date</p>
        <h1 id="hero-title" className="cl-display cl-hero__title">
          <motion.span className="cl-hero__line" initial={reduce ? false : { opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, ease: EASE }}>
            One honest answer to
          </motion.span>
          <motion.span className="cl-hero__line" initial={reduce ? false : { opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, delay: 0.1, ease: EASE }}>
            <span className="cl-quote">&ldquo;are we on track?&rdquo;</span>
          </motion.span>
        </h1>
        <div className="cl-hero__foot">
          <p className="cl-lede">
            Closer reads your team&apos;s Jira, works out the real odds of the date you promised, and lets AI agents for
            quality, capacity, cost and commitment agree on a plan that managers, developers, finance and sales all see.
          </p>
          <div className="cl-ctas">
            <a href="/sign-up" className="cl-btn">Check your project <ArrowRight size={18} aria-hidden /></a>
            <a href={LINKS.film} className="cl-btn cl-btn--ghost"><Play size={16} aria-hidden /> Watch the film</a>
          </div>
        </div>
      </div>
      <div className="cl-wrap">
        <PromiseCheck />
      </div>
    </section>
  )
}

function Problem() {
  return (
    <section className="cl-section" aria-labelledby="problem-title">
      <div className="cl-wrap">
        <div className="cl-head">
          <h2 id="problem-title" className="cl-display cl-h2">Everyone has a different answer.</h2>
          <p className="cl-body">
            &ldquo;It&apos;ll be ready by Friday.&rdquo; Then Friday comes. At work it&apos;s the same story, just bigger: a
            launch date promised to customers, a company planning around it, and every week someone asks whether
            you&apos;re on track. The facts are already sitting in Jira. Nobody has put them together.
          </p>
        </div>
        <ul className="cl-roles">
          {ROLES.map((r) => (
            <li key={r.who}>
              <span>{r.who}</span>
              <q>{r.says.replace(/[“”]/g, '')}</q>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

function Steps() {
  return (
    <section id="how" className="cl-section" aria-labelledby="steps-title">
      <div className="cl-wrap">
        <div className="cl-head">
          <h2 id="steps-title" className="cl-display cl-h2">From Jira to one plan, in five steps.</h2>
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
                <img src={s.img} alt={s.alt} width={1400} height={760} loading="lazy" />
              </div>
            </li>
          ))}
        </ol>
      </div>
    </section>
  )
}

function Plans() {
  return (
    <section className="cl-section cl-pitch" aria-labelledby="plans-title">
      <div className="cl-wrap cl-editor">
        <div>
          <p className="cl-kicker cl-kicker--pitch">Odds, not opinions</p>
          <h2 id="plans-title" className="cl-display cl-h2">Every plan, tested on the same 10,000 futures.</h2>
          <p className="cl-body cl-body--pitch">
            Each option is simulated against the same futures, so you compare like with like. The agents only judge
            the numbers; nothing changes in Jira until you approve.
          </p>
        </div>
        <dl className="cl-tools">
          {PLANS.map(([plan, pct]) => (
            <div key={plan} className={pct >= 89 ? 'is-pick' : ''}>
              <dt>{plan}</dt>
              <dd>
                <span className="cl-bar"><span style={{ width: `${pct}%` }} /></span>
                <b>{pct}%</b> for {PROMISE.date}
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  )
}

function Roles() {
  const views = [
    ['/landing/developer-view.webp', 'Developers', 'The tickets that moved, and why, without another status meeting.', 'Developer view with changes to your work and the team breakdown'],
    ['/landing/finance-view.webp', 'Finance', 'Cost of open decisions, budget, and the weekly cost of slipping.', 'Finance dashboard with cost of open decisions and budget overview'],
    ['/landing/executive-view.webp', 'Executives', 'One line: on track or not, by when, and what was decided.', 'Executive dashboard with one-line status'],
  ] as const
  return (
    <section id="roles" className="cl-section" aria-labelledby="roles-title">
      <div className="cl-wrap">
        <div className="cl-head">
          <h2 id="roles-title" className="cl-display cl-h2">Same facts, for every role.</h2>
          <p className="cl-body">When the plan changes, every view changes with it. Nobody reconciles spreadsheets.</p>
        </div>
        <ul className="cl-proof">
          {views.map(([src, who, text, alt]) => (
            <li key={who}>
              <img src={src} alt={alt} width={1400} height={760} loading="lazy" />
              <p><strong>{who}</strong> {text}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}

function Rules() {
  return (
    <section className="cl-section cl-rules" aria-labelledby="rules-title">
      <div className="cl-wrap">
        <h2 id="rules-title" className="cl-sr">How Closer decides</h2>
        <div className="cl-rule">
          <p className="cl-rule__big">Odds, <mark className="is-lit">not promises.</mark></p>
          <p className="cl-rule__text">Forecasts come from your team&apos;s own completed work, replayed thousands of times, not from a velocity guess.</p>
        </div>
        <div className="cl-rule">
          <p className="cl-rule__big">Agents argue. <span className="cl-ev">You decide.</span></p>
          <p className="cl-rule__text">Each agent guards one thing. The arbiter explains its pick, and nothing changes until you approve.</p>
        </div>
        <div className="cl-rule">
          <p className="cl-rule__big">Jira stays the source of truth.</p>
          <p className="cl-rule__text">Closer reads your tickets and their history, and writes back only approved changes, with an undo.</p>
        </div>
      </div>
    </section>
  )
}

function Closing() {
  return (
    <section className="cl-closing" aria-labelledby="closing-title">
      <div className="cl-wrap">
        <h2 id="closing-title" className="cl-display cl-closing__title">
          Know before Friday whether it&apos;s <span className="cl-quote">really ready.</span>
        </h2>
        <div className="cl-ctas">
          <a href="/sign-up" className="cl-btn">Start free <ArrowRight size={18} aria-hidden /></a>
          <a href={LINKS.repo} className="cl-btn cl-btn--ghost"><Github size={16} aria-hidden /> Read the code</a>
        </div>
        <ul className="cl-closing__checks">
          <li><Check size={16} aria-hidden /> Jira Cloud or Server</li>
          <li><Check size={16} aria-hidden /> Try it on a public project</li>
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
          <a href={LINKS.film}>Film</a>
          <a href={LINKS.repo}>GitHub</a>
          <a href="/privacy">Privacy</a>
          <a href="/terms">Terms</a>
        </nav>
        <p>For your own day: <a href={LINKS.cadence}>Cadence</a>.</p>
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
        <Plans />
        <Roles />
        <Rules />
        <Closing />
      </main>
      <Footer />
    </div>
  )
}
