-- 集章系統資料表（Netlify 部署時自動套用）

CREATE TABLE users (
    id            BIGSERIAL PRIMARY KEY,
    external_id   TEXT NOT NULL UNIQUE,      -- 測試階段：瀏覽器產生的裝置 UUID；之後可換成學號 / LINE ID
    display_name  TEXT NOT NULL DEFAULT '訪客',
    created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE campaigns (
    id             BIGSERIAL PRIMARY KEY,
    slug           TEXT NOT NULL UNIQUE,
    title          TEXT NOT NULL,
    starts_at      TIMESTAMPTZ,
    ends_at        TIMESTAMPTZ,
    complete_count INT,                      -- NULL = 全部地點
    status         TEXT NOT NULL DEFAULT 'draft'
                   CHECK (status IN ('draft', 'active', 'ended')),
    created_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE spots (
    id            BIGSERIAL PRIMARY KEY,
    campaign_id   BIGINT NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
    code          TEXT NOT NULL,             -- 印在 QR 網址上的代碼
    name          TEXT NOT NULL,
    sort_order    INT NOT NULL DEFAULT 0,
    is_active     BOOLEAN NOT NULL DEFAULT true,
    UNIQUE (campaign_id, code)
);

CREATE TABLE stamps (
    id            BIGSERIAL PRIMARY KEY,
    user_id       BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    campaign_id   BIGINT NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
    spot_id       BIGINT NOT NULL REFERENCES spots(id) ON DELETE CASCADE,
    stamped_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
    method        TEXT NOT NULL DEFAULT 'qr',
    UNIQUE (user_id, spot_id)
);
CREATE INDEX stamps_user_campaign ON stamps (user_id, campaign_id);

CREATE TABLE rewards (
    id            BIGSERIAL PRIMARY KEY,
    campaign_id   BIGINT NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
    threshold     INT NOT NULL CHECK (threshold > 0),
    name          TEXT NOT NULL,
    stock         INT
);

CREATE TABLE redemptions (
    id            BIGSERIAL PRIMARY KEY,
    user_id       BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    reward_id     BIGINT NOT NULL REFERENCES rewards(id) ON DELETE CASCADE,
    redeemed_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (user_id, reward_id)
);

-- 範例資料：校園十二景（code 要和 lib/spots.mjs 一致）
INSERT INTO campaigns (slug, title, status) VALUES ('campus-12-spots', '校園十二景集章卡', 'active');

INSERT INTO spots (campaign_id, code, name, sort_order)
SELECT c.id, t.code, t.name, t.ord
FROM campaigns c,
(VALUES
    ('library','圖書館',1), ('field','操場',2), ('canteen','學生餐廳',3),
    ('arts','藝文中心',4), ('trail','後山步道',5), ('clubs','社團大樓',6),
    ('comm','傳播學院',7), ('gate','校門口',8), ('pool','游泳池',9),
    ('admin','行政大樓',10), ('bookstore','書店',11), ('dorms','宿舍區',12)
) AS t(code, name, ord)
WHERE c.slug = 'campus-12-spots';

INSERT INTO rewards (campaign_id, threshold, name, stock)
SELECT id, 6, '校園明信片', NULL FROM campaigns WHERE slug = 'campus-12-spots'
UNION ALL
SELECT id, 12, '十二景帆布袋', 300 FROM campaigns WHERE slug = 'campus-12-spots';
