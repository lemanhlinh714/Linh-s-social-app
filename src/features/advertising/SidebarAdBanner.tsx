import {useEffect, useState} from 'react'
import {View} from 'react-native'
import {Image} from 'expo-image'
import {msg} from '@lingui/core/macro'
import {useLingui} from '@lingui/react'
import {useQuery} from '@tanstack/react-query'

import {STALE} from '#/state/queries'
import {createQueryKey} from '#/state/queries/util'
import {atoms as a, useTheme} from '#/alf'
import {InlineLinkText, Link} from '#/components/Link'
import {Text} from '#/components/Typography'
import {SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL} from '#/env'
import {
  AD_BOOKING_PROFILE_URL,
  AD_ROTATION_SECONDS,
  MAX_SIDEBAR_ADS,
  type SidebarAd,
} from './constants'

type SupabaseSidebarAd = {
  id: string
  title: string | null
  description: string | null
  image_path: string
  target_url: string
}

async function fetchSidebarAds(): Promise<SidebarAd[]> {
  if (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY) return []

  const params = new URLSearchParams({
    select: 'id,title,description,image_path,target_url',
    is_active: 'eq.true',
    order: 'sort_order.asc',
  })
  const response = await fetch(
    `${SUPABASE_URL}/rest/v1/sidebar_ads?${params.toString()}`,
    {
      headers: {
        apikey: SUPABASE_PUBLISHABLE_KEY,
        Authorization: `Bearer ${SUPABASE_PUBLISHABLE_KEY}`,
      },
    },
  )

  if (!response.ok) return []

  const rows = (await response.json()) as SupabaseSidebarAd[]
  return rows
    .filter(row => {
      try {
        const url = new URL(row.target_url)
        return url.protocol === 'http:' || url.protocol === 'https:'
      } catch {
        return false
      }
    })
    .map(row => ({
      id: row.id,
      title: row.title || undefined,
      description: row.description || undefined,
      imagePath: row.image_path,
      targetUrl: row.target_url,
    }))
}

export function SidebarAdBanner({
  ads,
  rotationSeconds = AD_ROTATION_SECONDS,
}: {
  ads?: SidebarAd[]
  rotationSeconds?: number
}) {
  const t = useTheme()
  const {_} = useLingui()
  const [imageFailed, setImageFailed] = useState(false)
  const remoteAdsQuery = useQuery({
    queryKey: createQueryKey('sidebarAds', {}),
    queryFn: fetchSidebarAds,
    staleTime: STALE.MINUTES.FIVE,
  })
  const sourceAds = ads ?? remoteAdsQuery.data ?? []
  const visibleAds = sourceAds.slice(0, MAX_SIDEBAR_ADS)
  const [activeIndex, setActiveIndex] = useState(0)
  const activeAd = visibleAds[activeIndex] ?? visibleAds[0]
  const adLabel = activeAd?.title || _(msg`Quảng cáo`)
  const bookingLabel = _(msg`Liên hệ để book quảng cáo`)

  useEffect(() => {
    setActiveIndex(0)
  }, [ads])

  useEffect(() => {
    setImageFailed(false)
  }, [activeAd?.id, activeAd?.imagePath])

  useEffect(() => {
    if (visibleAds.length < 2 || rotationSeconds <= 0) return

    const interval = setInterval(() => {
      setActiveIndex(index => (index + 1) % visibleAds.length)
    }, rotationSeconds * 1000)

    return () => clearInterval(interval)
  }, [rotationSeconds, visibleAds.length])

  if (!activeAd) return null

  const imagePath = activeAd.imagePath.trim()
  let imageUrl = imagePath

  if (!/^https?:\/\//i.test(imagePath)) {
    const normalizedPath = imagePath.replace(/^\/+/g, '')
    const encodedImagePath = normalizedPath
      .replace(/^sidebar-ads\//, '')
      .split('/')
      .map(segment => encodeURIComponent(segment))
      .join('/')
    imageUrl = `${SUPABASE_URL}/storage/v1/object/public/sidebar-ads/${encodedImagePath}`
  }

  return (
    <View style={[a.w_full, a.gap_xs]}>
      <Link
        to={activeAd.targetUrl}
        label={adLabel}
        accessibilityHint={activeAd.description || adLabel}
        style={[
          a.w_full,
          a.rounded_md,
          a.border,
          a.p_0,
          a.overflow_hidden,
          t.atoms.border_contrast_low,
        ]}>
        <View style={[a.w_full, {minHeight: 120}]}>
          {!imageFailed && (
            <Image
              accessibilityIgnoresInvertColors
              source={{uri: imageUrl}}
              alt={activeAd.description || adLabel}
              contentFit="cover"
              onError={() => setImageFailed(true)}
              style={[a.w_full, {aspectRatio: 300 / 120}]}
            />
          )}
          {imageFailed && (
            <View
              style={[
                a.w_full,
                a.align_center,
                a.justify_center,
                a.p_lg,
                {aspectRatio: 300 / 120},
                t.atoms.bg_contrast_25,
              ]}>
              <Text style={[a.text_sm, a.text_center]}>{adLabel}</Text>
            </View>
          )}
        </View>
      </Link>
      <InlineLinkText
        to={AD_BOOKING_PROFILE_URL}
        label={bookingLabel}
        style={[a.text_sm, a.text_center]}>
        {bookingLabel}
      </InlineLinkText>
    </View>
  )
}
