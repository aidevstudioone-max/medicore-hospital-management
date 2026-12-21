import { useEffect, useRef, useState } from 'react'
import { motion, AnimatePresence, useInView, useReducedMotion, useScroll, useSpring, useMotionValueEvent } from 'framer-motion'
import { IconMenu, IconClose } from './components/Icons.jsx'

const ease = [0.22, 1, 0.3, 1]
const rise = (d = 0) => ({ initial: { opacity: 0, y: 28 }, whileInView: { opacity: 1, y: 0 }, viewport: { once: true, amount: 0.3 }, transition: { duration: 0.8, delay: d, ease } })

/* -------- waveform builders (one beat = `w` px wide) -------- */
function ecg(beats, w, h, base = 0.62) {
  const y0 = h * base
  let d = `M0 ${y0}`
  for (let i = 0; i < beats; i++) {
    const x = i * w
    d += ` L${x + w * 0.18} ${y0} Q${x + w * 0.23} ${y0 - h * 0.12} ${x + w * 0.28} ${y0}`
    d += ` L${x + w * 0.36} ${y0} L${x + w * 0.39} ${y0 + h * 0.1} L${x + w * 0.43} ${h * 0.06} L${x + w * 0.47} ${y0 + h * 0.28} L${x + w * 0.5} ${y0}`
    d += ` L${x + w * 0.6} ${y0} Q${x + w * 0.68} ${y0 - h * 0.2} ${x + w * 0.76} ${y0} L${x + w} ${y0}`
  }
  return d
}
function pleth(beats, w, h) {
  let d = `M0 ${h * 0.75}`
  for (let i = 0; i < beats; i++) {
    const x = i * w
    d += ` C${x + w * 0.12} ${h * 0.75} ${x + w * 0.18} ${h * 0.12} ${x + w * 0.3} ${h * 0.18}`
    d += ` C${x + w * 0.4} ${h * 0.24} ${x + w * 0.42} ${h * 0.46} ${x + w * 0.5} ${h * 0.42}`
    d += ` C${x + w * 0.6} ${h * 0.4} ${x + w * 0.75} ${h * 0.75} ${x + w} ${h * 0.75}`
  }
  return d
}
function resp(cycles, w, h) {
  let d = `M0 ${h * 0.5}`
  for (let i = 0; i < cycles; i++) {
    const x = i * w
    d += ` C${x + w * 0.25} ${h * 0.1} ${x + w * 0.25} ${h * 0.1} ${x + w * 0.5} ${h * 0.5} C${x + w * 0.75} ${h * 0.9} ${x + w * 0.75} ${h * 0.9} ${x + w} ${h * 0.5}`
  }
  return d
}
const Beat = (p) => (<svg viewBox="0 0 22 14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" {...p}><path d="M1 8h5l2-6 3 11 2-5h8" /></svg>)
const Arrow = () => (<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M5 12h14M13 6l6 6-6 6" /></svg>)
const BedIcon = () => (<svg viewBox="0 0 40 30" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M3 25V6M3 18h34v7M37 18v-4a4 4 0 0 0-4-4H17v8" /><circle cx="10" cy="13" r="3" /></svg>)

/* -------- nav -------- */
const LINKS = [['#beds', 'Bed board'], ['#pathway', 'Care pathway'], ['#preview', 'Live demo'], ['#pricing', 'Pricing']]
function Nav() {
  const [on, setOn] = useState(false)
  const [open, setOpen] = useState(false)
  useEffect(() => { const f = () => setOn(scrollY > 8); f(); addEventListener('scroll', f, { passive: true }); return () => removeEventListener('scroll', f) }, [])
  return (
    <header className={`nav ${on ? 'on' : ''}`}>
      <div className="wrap nav-in">
        <a href="#top" className="logo"><span className="logo-mark"><Beat width="18" height="12" /></span>MediCore</a>
        <nav className="nav-links">{LINKS.map(([h, l]) => <a key={h} href={h}>{l}</a>)}</nav>
        <a href="app.html" className="btn btn-ink nav-cta" style={{ padding: '11px 18px' }}><Beat className="beat" /> Open the ward</a>
        <button className="burger" aria-label="Menu" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? <IconClose /> : <IconMenu />}</button>
      </div>
      <AnimatePresence>
        {open && (
          <motion.div className="mnav" initial={{ height: 0 }} animate={{ height: 'auto' }} exit={{ height: 0 }} style={{ overflow: 'hidden' }}>
            {LINKS.map(([h, l]) => <a key={h} href={h} onClick={() => setOpen(false)}>{l}</a>)}
            <a href="app.html">Open the live demo →</a>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  )
}

/* -------- monitor -------- */
function Wave({ d, color, label, dur, width = 1200 }) {
  return (
    <div className="wave">
      <span className="lbl" style={{ color }}>{label}</span>
      <svg viewBox={`0 0 600 70`} preserveAspectRatio="none">
        <g style={{ animation: `waveRun ${dur}s linear infinite` }}>
          <path d={d} stroke={color} style={{ filter: `drop-shadow(0 0 4px ${color})` }} />
          <path d={d} stroke={color} transform={`translate(${width / 2} 0)`} style={{ filter: `drop-shadow(0 0 4px ${color})` }} />
        </g>
      </svg>
    </div>
  )
}
function Monitor() {
  const still = useReducedMotion()
  const [v, setV] = useState({ hr: 76, spo2: 98, sys: 118, dia: 76 })
  const [clock, setClock] = useState('')
  useEffect(() => {
    const tick = () => setClock(new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }))
    tick()
    if (still) return
    const id = setInterval(() => {
      tick()
      setV((o) => ({
        hr: Math.max(68, Math.min(84, o.hr + Math.round((Math.random() - 0.5) * 4))),
        spo2: Math.random() < 0.8 ? o.spo2 : Math.max(96, Math.min(99, o.spo2 + (Math.random() < 0.5 ? -1 : 1))),
        sys: Math.max(112, Math.min(124, o.sys + Math.round((Math.random() - 0.5) * 3))),
        dia: Math.max(72, Math.min(80, o.dia + Math.round((Math.random() - 0.5) * 2)))
      }))
    }, 1300)
    return () => clearInterval(id)
  }, [still])
  return (
    <div className="monitor" role="img" aria-label="Patient monitor showing heart rate, oxygen saturation and blood pressure">
      <style>{`@keyframes waveRun { from { transform: translateX(0) } to { transform: translateX(-600px) } }`}</style>
      <div className="mon-head"><span><b>WARD B · BED 07</b> &nbsp;Ananya Rao, 34F</span><span className="live">● {clock}</span></div>
      <div className="mon-screen">
        <div className="mon-waves">
          <Wave d={ecg(8, 150, 70)} color="#3ddc97" label="II  ECG" dur={2.6} />
          <Wave d={pleth(8, 150, 70)} color="#5ad1f0" label="PLETH" dur={2.6} />
          <Wave d={resp(4, 300, 70)} color="#ffb547" label="RESP" dur={5.2} />
        </div>
        <div className="mon-nums">
          <div className="num hr"><small><span>HR</span><span>bpm</span></small><b>{v.hr}<span className="heart">♥</span></b></div>
          <div className="num spo2"><small><span>SpO₂</span><span>%</span></small><b>{v.spo2}</b></div>
          <div className="num bp"><small><span>NIBP</span><span>mmHg</span></small><b style={{ fontSize: '1.5rem' }}>{v.sys}/{v.dia}</b></div>
        </div>
      </div>
      <div className="mon-foot"><span className="ok">● All parameters in range</span><span>MediCore · bedside view</span></div>
    </div>
  )
}

function Hero() {
  const long = ecg(10, 280, 160, 0.6)
  return (
    <section id="top" className="hero">
      <svg className="hero-trace" viewBox="0 0 2800 160" preserveAspectRatio="none" aria-hidden="true">
        <path d={long} /><path className="run" d={long} />
      </svg>
      <div className="wrap hero-grid">
        <div>
          <motion.span className="eyebrow" initial={{ opacity: 0 }} animate={{ opacity: 1 }}><span className="pulse" />Hospital & clinic management</motion.span>
          <motion.h1 initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.9, ease }}>
            Calm wards.<br /><span className="soft">Clear heads.</span><br />
            <span className="beat-word">Every patient
              <svg viewBox="0 0 300 30" preserveAspectRatio="none" aria-hidden="true">
                <motion.path d="M2 20 H120 L132 6 L146 28 L158 2 L170 20 H298" initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.4, delay: 0.6, ease: 'easeInOut' }} />
              </svg>
            </span>, one screen.
          </motion.h1>
          <motion.p className="lede" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.4 }}>
            MediCore brings OPD, IPD, beds, nursing, lab, radiology, pharmacy, billing and insurance into one quiet system — so your team spends the shift on patients, not paperwork.
          </motion.p>
          <motion.div className="hero-cta" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.55, ease }}>
            <a href="app.html" className="btn btn-ink"><Beat className="beat" /> Try the live demo</a>
            <a href="#beds" className="btn btn-line">See the bed board</a>
          </motion.div>
          <motion.div className="hero-trust" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.8 }}>
            <div><b>14</b>modules, one login</div>
            <div><b>GST</b>invoices built in</div>
            <div><b>0</b>installs needed</div>
          </motion.div>
        </div>
        <motion.div initial={{ opacity: 0, y: 40, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ duration: 1, delay: 0.2, ease }}>
          <Monitor />
        </motion.div>
      </div>
    </section>
  )
}

/* -------- bed board -------- */
const WARDS = [
  { name: 'General Ward A', beds: 12 },
  { name: 'Cardiac ICU', beds: 6 },
  { name: 'Paediatrics', beds: 6 }
]
const TOTAL = WARDS.reduce((s, w) => s + w.beds, 0)
function initialBeds() {
  const pattern = [1, 1, 0, 1, 1, 1, 0, 1, 0, 1, 1, 0, 1, 1, 1, 0, 1, 1, 1, 0, 1, 0, 1, 1]
  return pattern.map((o, i) => ({ on: !!o, crit: i === 13 || i === 4 }))
}
function BedBoard() {
  const still = useReducedMotion()
  const ref = useRef(null)
  const inView = useInView(ref, { amount: 0.3 })
  const [beds, setBeds] = useState(initialBeds)
  const [just, setJust] = useState(-1)
  useEffect(() => {
    if (still || !inView) return
    const id = setInterval(() => {
      setBeds((b) => {
        const n = b.map((x) => ({ ...x }))
        const i = Math.floor(Math.random() * n.length)
        n[i].on = !n[i].on
        n[i].crit = n[i].on && Math.random() < 0.15
        setJust(i)
        return n
      })
    }, 1500)
    return () => clearInterval(id)
  }, [still, inView])
  const occ = beds.filter((b) => b.on).length
  const pct = Math.round((occ / TOTAL) * 100)
  const C = 2 * Math.PI * 50
  let k = 0
  return (
    <section id="beds" className="sec" ref={ref}>
      <div className="wrap board-wrap">
        <motion.div {...rise()}>
          <span className="eyebrow">IPD & bed management</span>
          <h2 className="h2">Know every bed <em>before</em> the ambulance arrives.</h2>
          <p className="lede" style={{ marginTop: 20 }}>Admit, transfer and discharge with a tap. Every ward's occupancy updates instantly — and the beds that need eyes on them glow red.</p>
          <div className="gauge">
            <svg viewBox="0 0 120 120"><circle className="bg" cx="60" cy="60" r="50" /><circle className="fg" cx="60" cy="60" r="50" strokeDasharray={C} strokeDashoffset={C * (1 - occ / TOTAL)} /></svg>
            <div><b>{pct}%</b><p>{occ} of {TOTAL} beds occupied</p></div>
          </div>
        </motion.div>
        <motion.div className="wards" {...rise(0.1)}>
          {WARDS.map((w) => {
            const start = k
            k += w.beds
            const slice = beds.slice(start, start + w.beds)
            return (
              <div className="ward" key={w.name}>
                <div className="ward-h"><h4>{w.name}</h4><span>{slice.filter((b) => b.on).length}/{w.beds} occupied</span></div>
                <div className="beds">
                  {slice.map((b, i) => (
                    <div key={i} className={`bed ${b.on ? 'on' : ''} ${b.crit ? 'crit' : ''} ${just === start + i ? 'just' : ''}`} title={b.on ? (b.crit ? 'Occupied · needs attention' : 'Occupied · stable') : 'Vacant'}>
                      <span className="tag">{String(i + 1).padStart(2, '0')}</span>
                      <BedIcon />
                    </div>
                  ))}
                </div>
              </div>
            )
          })}
        </motion.div>
      </div>
    </section>
  )
}

/* -------- care pathway (scroll-lit) -------- */
const STEPS = [
  { h: 'Registration & OPD', p: 'Register a patient in seconds, book the doctor, and watch the queue move from waiting to consultation.', chips: ['Patients', 'Appointments', 'Doctor schedule'] },
  { h: 'Emergency triage', p: 'Critical, serious, normal — the ER board sorts itself so the sickest patient is always on top.', chips: ['Triage priority', 'ER board', 'Alerts'] },
  { h: 'Lab & radiology', p: 'Orders, sample collection, scans and reports — with critical values flagged the moment they land.', chips: ['Lab orders', 'Critical flags', 'Scans'] },
  { h: 'Admission & nursing', p: 'Ward-by-ward bed board, medication rounds with dose check-offs, and discharge in one tap.', chips: ['IPD & beds', 'Nursing rounds', 'Discharge'] },
  { h: 'Pharmacy & stores', p: 'Stock levels with reorder points, so the crash cart and the dispensary never run dry.', chips: ['Pharmacy', 'Inventory', 'Reorder alerts'] },
  { h: 'Billing & insurance', p: 'GST-ready invoices built from the services used, and insurance claims tracked from pre-auth to settlement.', chips: ['GST invoices', 'Claims', 'Reports'] }
]
function Pathway() {
  const ref = useRef(null)
  const { scrollYProgress } = useScroll({ target: ref, offset: ['start 70%', 'end 60%'] })
  const fill = useSpring(scrollYProgress, { stiffness: 120, damping: 30 })
  const [lit, setLit] = useState(0)
  useMotionValueEvent(scrollYProgress, 'change', (v) => setLit(Math.round(v * STEPS.length)))
  return (
    <section id="pathway" className="sec path-sec">
      <div className="wrap">
        <motion.div {...rise()}>
          <span className="eyebrow">The care pathway</span>
          <h2 className="h2">From the front desk <em>to discharge,</em> nothing falls through.</h2>
          <p className="lede" style={{ marginTop: 20 }}>Every module hands the patient to the next one — the same record, the same screen, the whole way through.</p>
        </motion.div>
        <div className="pathway" ref={ref}>
          <div className="pathway-line"><motion.i style={{ scaleY: fill }} /></div>
          {STEPS.map((s, i) => (
            <div key={s.h} className={`step ${i < lit ? 'lit' : ''}`}>
              <div className="node">{String(i + 1).padStart(2, '0')}</div>
              <div className="step-body">
                <div><h3>{s.h}</h3><p>{s.p}</p></div>
                <div className="chips">{s.chips.map((c) => <span key={c} className="chip">{c}</span>)}</div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

function Preview() {
  return (
    <section id="preview" className="sec" style={{ background: 'var(--paper-2)' }}>
      <div className="wrap">
        <motion.div {...rise()} style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'end', gap: 20, marginBottom: 40 }}>
          <div>
            <span className="eyebrow"><span className="pulse" />Live, not a screenshot</span>
            <h2 className="h2">Walk the ward <em>yourself.</em></h2>
          </div>
          <a href="app.html" className="btn btn-ink">Open full screen <Arrow /></a>
        </motion.div>
        <motion.div className="frame" initial={{ opacity: 0, y: 60 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: 0.15 }} transition={{ duration: 1, ease }}>
          <div className="frame-bar"><i /><i /><i /><span style={{ marginLeft: 10 }}>medicore.thikaana.co/app</span></div>
          <iframe src="app.html" title="MediCore live demo" loading="lazy" />
        </motion.div>
      </div>
    </section>
  )
}

const PLANS = [
  { name: 'Clinic', price: '₹2,999', unit: '/mo', desc: 'For single clinics and small nursing homes up to 30 beds.', features: ['Up to 30 beds', 'OPD & IPD management', 'Billing & invoicing', 'Email support'], cta: 'Try the live demo', href: 'app.html' },
  { name: 'Hospital', price: '₹7,499', unit: '/mo', desc: 'For hospitals up to 150 beds, running multiple departments.', features: ['Up to 150 beds', 'Everything in Clinic', 'Lab & pharmacy tracking', 'Doctor scheduling', 'Priority support'], cta: 'Try the live demo', href: 'app.html', feat: true },
  { name: 'Enterprise', price: 'Custom', unit: '', desc: 'For multi-facility hospital groups and chains.', features: ['Unlimited beds & facilities', 'Everything in Hospital', 'Multi-facility reporting', 'Dedicated onboarding'], cta: 'Talk to us', href: 'https://thikaana.co/#contact' }
]
function Pricing() {
  return (
    <section id="pricing" className="sec">
      <div className="wrap">
        <motion.div {...rise()} style={{ textAlign: 'center' }}>
          <span className="eyebrow">Pricing</span>
          <h2 className="h2">The right dose <em>for your size.</em></h2>
        </motion.div>
        <div className="pads" style={{ marginInline: 'auto' }}>
          {PLANS.map((p, i) => (
            <motion.div key={p.name} className={`pad ${p.feat ? 'feat' : ''}`} initial={{ opacity: 0, y: 40, rotate: i === 0 ? -2 : i === 2 ? 2 : 0 }} whileInView={{ opacity: 1, y: p.feat ? -12 : 0, rotate: 0 }} viewport={{ once: true, amount: 0.3 }} transition={{ duration: 0.8, delay: i * 0.1, ease }}>
              {p.feat && <span className="stamp">MOST PRESCRIBED</span>}
              <div className="rx">℞</div>
              <h3>{p.name}</h3>
              <p className="for">{p.desc}</p>
              <div className="dose">{p.price}<small>{p.unit}</small></div>
              <ul>{p.features.map((f) => <li key={f}>{f}</li>)}</ul>
              <a href={p.href} className={`btn ${p.feat ? 'btn-hr' : 'btn-line'}`}>{p.cta}</a>
              <div className="sig">sig. — Dr. MediCore</div>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  )
}

function Cta() {
  return (
    <section className="sec cta">
      <div className="wrap">
        <svg className="cta-line" viewBox="0 0 1000 120" preserveAspectRatio="none" aria-hidden="true">
          <motion.path d="M0 80 H380 L400 80 L412 92 L430 10 L448 112 L462 80 H520 Q545 50 570 80 H1000" initial={{ pathLength: 0 }} whileInView={{ pathLength: 1 }} viewport={{ once: true, amount: 0.6 }} transition={{ duration: 1.8, ease: 'easeInOut' }} />
        </svg>
        <motion.h2 {...rise()}>Take its pulse.</motion.h2>
        <motion.p {...rise(0.1)}>No sign-up, no install. Open the demo hospital and run a shift — register a patient, admit to a bed, raise a GST invoice.</motion.p>
        <motion.div {...rise(0.2)}><a href="app.html" className="btn btn-ink"><Beat className="beat" /> Open the live demo</a></motion.div>
      </div>
    </section>
  )
}

function Footer() {
  return (
    <footer className="foot">
      <div className="wrap">
        <div className="foot-in">
          <a href="#top" className="logo"><span className="logo-mark"><Beat width="18" height="12" /></span>MediCore</a>
          <nav>{LINKS.map(([h, l]) => <a key={h} href={h}>{l}</a>)}</nav>
        </div>
        <small>© 2026 MediCore. Demo product by ठिkaana — no real patient data is processed; all data lives in your browser.</small>
      </div>
    </footer>
  )
}

export default function App() {
  return (
    <>
      <Nav />
      <main>
        <Hero />
        <BedBoard />
        <Pathway />
        <Preview />
        <Pricing />
        <Cta />
      </main>
      <Footer />
    </>
  )
}
