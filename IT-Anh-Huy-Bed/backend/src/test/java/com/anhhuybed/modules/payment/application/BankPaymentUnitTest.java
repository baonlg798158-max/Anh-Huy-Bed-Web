package com.anhhuybed.modules.payment.application;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.Test;

class BankPaymentUnitTest {

    @Test
    void normalizeStripsBankNoise() {
        assertEquals("MBVCB12345AHB202612150012CTTUNGUYENVANA", BankPaymentService.normalize("MBVCB.12345.AHB-20261215-0012.CT tu nguyen van a"));
        assertTrue(BankPaymentService.normalize("ahb 20261215 0012 thanh toan").contains("AHB202612150012"));
        assertEquals("", BankPaymentService.normalize(null));
    }

    @Test
    void hmacMatchesKnownVector() {
        // RFC 4231 test case 2
        assertEquals("5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843",
            BankPaymentService.hmacHex("Jefe", "what do ya want for nothing?"));
    }

    @Test
    void qrUrlEncodesContent() {
        String u = BankPaymentService.qrUrl("970436", "0123456789", "ANH HUY BED", 1_500_000, "AHB202612150012");
        assertEquals("https://img.vietqr.io/image/970436-0123456789-compact2.png?amount=1500000&addInfo=AHB202612150012&accountName=ANH+HUY+BED", u);
    }
}
