import type { Metadata } from "next";
import { CartCheckoutClient } from "@/components/cart/CartCheckoutClient";

export const metadata: Metadata = {
  title: "Giỏ hàng & đặt hàng — Ánh Huy Bed",
};

export default function CartPage() {
  return <CartCheckoutClient />;
}
