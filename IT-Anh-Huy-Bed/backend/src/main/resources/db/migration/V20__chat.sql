-- Chat trực tiếp trên web: khách (đăng nhập hoặc khách vãng lai để lại tên + SĐT) nhắn, nhân viên trả lời trong Admin "Tin nhắn".
CREATE TABLE chat_conversations (
    id               BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    -- Mã bí mật khách giữ trong trình duyệt để xem lại cuộc trò chuyện (khách vãng lai không có tài khoản).
    access_token     TEXT NOT NULL UNIQUE CHECK (length(access_token) BETWEEN 32 AND 64),
    customer_id      BIGINT REFERENCES customers(id) ON DELETE SET NULL,
    guest_name       TEXT NOT NULL CHECK (length(guest_name) BETWEEN 1 AND 100),
    guest_phone      TEXT NOT NULL CHECK (length(guest_phone) BETWEEN 8 AND 15),
    status           TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'CLOSED')),
    page_url         TEXT CHECK (length(page_url) <= 300),
    last_message_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    last_preview     TEXT CHECK (length(last_preview) <= 160),
    last_sender      TEXT CHECK (last_sender IN ('CUSTOMER', 'STAFF')),
    unread_staff     INT NOT NULL DEFAULT 0 CHECK (unread_staff >= 0),
    unread_customer  INT NOT NULL DEFAULT 0 CHECK (unread_customer >= 0),
    created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_chat_conv_last ON chat_conversations (last_message_at DESC);
CREATE INDEX idx_chat_conv_customer ON chat_conversations (customer_id);
CREATE INDEX idx_chat_conv_phone ON chat_conversations (guest_phone);

CREATE TABLE chat_messages (
    id               BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    conversation_id  BIGINT NOT NULL REFERENCES chat_conversations(id) ON DELETE CASCADE,
    sender           TEXT NOT NULL CHECK (sender IN ('CUSTOMER', 'STAFF')),
    -- Nhân viên trả lời (chỉ hiện trong Admin, không bao giờ gửi cho khách).
    staff_id         BIGINT REFERENCES staff_users(id) ON DELETE SET NULL,
    body             TEXT NOT NULL CHECK (length(body) BETWEEN 1 AND 2000),
    created_at       TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX idx_chat_msg_conv ON chat_messages (conversation_id, id);
