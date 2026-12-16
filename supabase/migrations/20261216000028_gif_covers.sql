-- =============================================================================
-- VBEATS — moving (GIF) beat covers
--
-- Beat and pack covers can be GIFs. The studio uploads the GIF, then the site
-- turns it into a much smaller moving WebP (/api/covers/animated) and removes
-- the GIF; if that can't be done the GIF itself stays as the cover.
-- * The covers bucket accepts image/gif as well as PNG, JPEG and WebP.
--
-- Run after files 1–27. Safe to run more than once.
-- =============================================================================

update storage.buckets
   set allowed_mime_types = array['image/png', 'image/jpeg', 'image/webp', 'image/gif']
 where id = 'covers';
