import { redirect } from "next/navigation";

// "/" tidak punya isi sendiri. proxy.ts sudah mengarahkan tamu ke /login
// dan user login ke dashboard sesuai role; redirect di sini cuma jaring
// pengaman kalau proxy tidak jalan (mis. matcher berubah).
export default function Home() {
  redirect("/login");
}
