'use client'

import Link from 'next/link'
import { useBox } from './box_provider'

const TABS: { label: string, href: string }[] = [
  { label: 'All centers', href: '/donation_centers' },
  { label: 'Map by zip code', href: '/map_by_zip' },
  { label: 'Search by wish list', href: '/search_by_wishlist' },
]

export default function DonorTabs(props: { current: string }) {
  const { completing } = useBox()

  return (
    <nav style={{ display: 'flex', gap: '12px', margin: '16px 0' }}>
      {TABS.map((tab) => {
        const isCurrent = tab.href === props.current

        const style = {
          padding: '10px 24px',
          border: '2px solid gray',
          borderRadius: '10px',
          textDecoration: 'none',
          color: isCurrent ? 'white' : 'inherit',
          backgroundColor: isCurrent ? '#45b0e0' : 'transparent',
          opacity: completing ? 0.5 : 1,
          cursor: completing ? 'not-allowed' : 'pointer',
        }

        // Prevent navigation while a donation is being submitted.
        if (completing) {
          return (
            <span
              key={tab.label}
              style={style}
              aria-disabled="true"
              title="Please wait for your donation to finish processing."
            >
              {tab.label}
            </span>
          )
        }

        return (
          <Link key={tab.label} href={tab.href} style={style}>
            {tab.label}
          </Link>
        )
      })}
    </nav>
  )
}