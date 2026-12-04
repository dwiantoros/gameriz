-- Direct-sold (sponsor) ads on /game-online: the public site's Worker (apps/web/worker/index.ts, POST /api/ad-event)
-- counts views and clicks per day (WIB), campaign, and slot, for the report sent to the advertiser.
-- A view is counted when at least half of the ad is on screen for 1 second (IAB viewability), once per page load.
-- Nothing about the visitor is stored.
CREATE TABLE IF NOT EXISTS ad_events (
  day TEXT NOT NULL,
  campaign TEXT NOT NULL DEFAULT '',
  slot TEXT NOT NULL,
  views INTEGER NOT NULL DEFAULT 0,
  clicks INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, campaign, slot)
);
