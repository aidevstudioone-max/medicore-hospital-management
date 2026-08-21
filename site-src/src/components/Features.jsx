import { motion } from 'framer-motion'
import Reveal, { RevealStagger, staggerItem } from './Reveal.jsx'
import { IconCalendar, IconBed, IconCash, IconUsers, IconFlask, IconChart } from './Icons.jsx'

const FEATURES = [
  { icon: IconCalendar, title: 'Unified OPD & IPD', body: 'Track outpatient visits and inpatient admissions in the same system — no switching tools mid-shift.' },
  { icon: IconBed, title: 'Real-time bed & ward management', body: "See every bed's status at a glance, and admit or discharge a patient in two clicks." },
  { icon: IconCash, title: 'Billing that reconciles itself', body: 'Consultation, room, pharmacy and lab charges roll up into one invoice automatically.' },
  { icon: IconUsers, title: 'Doctor & staff scheduling', body: 'Departments, specializations and on-duty status for every doctor and nurse, always current.' },
  { icon: IconFlask, title: 'Lab & pharmacy tracking', body: 'Order tests, track report status, and flag low pharmacy stock before it becomes a problem.' },
  { icon: IconChart, title: 'Live reporting', body: 'Occupancy, revenue and patient-flow trends update the moment something happens on the floor.' },
]

export default function Features() {
  return (
    <section id="features" className="border-t border-border py-24 md:py-28">
      <div className="mx-auto max-w-6xl px-6">
        <Reveal className="mx-auto mb-14 max-w-[54ch] text-center">
          <span className="mb-4 inline-block rounded-full bg-teal-light px-3.5 py-1.5 font-sans text-[.72rem] font-semibold uppercase tracking-[.07em] text-teal-dark">Features</span>
          <h2 className="mb-4 font-display text-[clamp(1.8rem,3.6vw,2.5rem)] font-semibold leading-[1.15] tracking-tight">Everything the ward needs, nothing it doesn't.</h2>
        </Reveal>
        <RevealStagger className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map(({ icon: Icon, title, body }) => (
            <motion.div key={title} variants={staggerItem} whileHover={{ y: -6 }} className="rounded-xl border border-border bg-surface p-6 transition-shadow hover:shadow-[0_20px_40px_-25px_rgba(11,107,99,.35)]">
              <div className="mb-4 grid h-11 w-11 place-items-center rounded-lg bg-teal-light text-teal-dark"><Icon width={19} height={19} /></div>
              <h3 className="mb-2 font-display text-[1.02rem] font-semibold">{title}</h3>
              <p className="text-[.86rem] leading-relaxed text-ink-soft">{body}</p>
            </motion.div>
          ))}
        </RevealStagger>
      </div>
    </section>
  )
}
