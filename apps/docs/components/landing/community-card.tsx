import { ArrowUpRight, Heart } from 'lucide-react'

import { community } from '@/constants/content'

/** 社区卡(替代模板的 Sponsors):欢迎帖 / Issues / first issue 三个真实入口 */
export function CommunityCard() {
  return (
    <div className="panel-card" id="community">
      <h3 className="h3">{community.title}</h3>
      <p className="panel-line">{community.line}</p>

      <div className="tiers">
        {community.tiers.map((tier) => (
          <div className="tier" key={tier.name}>
            <Heart
              className="tier-heart"
              size={15}
              strokeWidth={2}
              aria-hidden="true"
            />
            <div className="tier-main">
              <p className="tier-name">
                {tier.name}
                <span className="tier-price">{tier.price}</span>
              </p>
              <p className="tier-perk">{tier.perk}</p>
            </div>
            <a
              className="tier-link link-draw"
              href={tier.href}
              aria-label={`前往${tier.name}`}
            >
              前往
              <ArrowUpRight size={12} strokeWidth={2} aria-hidden="true" />
            </a>
          </div>
        ))}
      </div>
    </div>
  )
}
