import { Suspense } from "react";
import CreateReturnClient from "@/components/returns/CreateReturnClient";
import { Loading } from "@/components/ui/kit";

export default function NewReturnPage() {
  return (
    <Suspense fallback={<Loading />}>
      <CreateReturnClient />
    </Suspense>
  );
}
