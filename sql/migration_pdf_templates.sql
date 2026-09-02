-- ============================================================
-- MIGRASI: Template PDF (editor Canva-style oleh admin)
-- ============================================================
-- STATUS: sudah dijalankan di Supabase produksi (dikonfirmasi user).
-- File ini disimpan di repo sebagai catatan skema — 9 migrasi
-- sebelumnya hilang karena tidak pernah di-commit. Aman dijalankan
-- ulang (semua statement idempotent) untuk menyiapkan environment baru.
--
-- Admin membuat template presentasi sekali, semua agent memakainya.
-- Halaman bertipe 'calculation_result' menandai lembar hasil hitungan;
-- yang benar-benar mengikat datanya adalah elemen tabel dengan
-- "dataSource":"calculation" di dalam kolom elements.

-- 1. Tabel template
CREATE TABLE IF NOT EXISTS public.pdf_templates (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  name text NOT NULL,
  description text,
  product_id uuid REFERENCES public.insurance_products(id) ON DELETE SET NULL,
  is_active boolean DEFAULT true,
  created_at timestamp with time zone DEFAULT now(),
  updated_at timestamp with time zone DEFAULT now(),
  CONSTRAINT pdf_templates_pkey PRIMARY KEY (id)
);

-- 2. Halaman per template
-- elements (JSONB): array elemen dengan posisi & ukuran absolut dalam
-- satuan piksel pada ruang A4 @96dpi (794 x 1123 px). Satuan ini dipilih
-- supaya @page { size: A4; margin: 0 } mencetak 1:1 tanpa konversi.
-- Lihat PAGE_WIDTH/PAGE_HEIGHT di lib/pdfTemplate.ts. Contoh isi:
-- [
--   {"id":"el1","type":"text","x":53,"y":80,"width":533,"height":107,
--    "content":"Proposal untuk {{clientName}}","fontSize":32,
--    "fontWeight":"bold","fontStyle":"normal","color":"#0F172A",
--    "align":"left","lineHeight":1.4},
--   {"id":"el2","type":"image","x":53,"y":267,"width":400,"height":267,
--    "url":"https://.../pdf-assets/xxx.png","objectFit":"cover","radius":8},
--   {"id":"el3","type":"shape","x":0,"y":0,"width":794,"height":160,
--    "shape":"rect","fill":"#4F46E5","radius":0,
--    "borderColor":"#4F46E5","borderWidth":0},
--   {"id":"el4","type":"table","x":53,"y":400,"width":667,"height":267,
--    "dataSource":"calculation","rows":[["MP","A Bruto"]],"headerRow":true,
--    "fontSize":12,"color":"#0F172A","headerFill":"#4F46E5",
--    "headerColor":"#FFFFFF","borderColor":"#E2E8F0"}
-- ]
CREATE TABLE IF NOT EXISTS public.pdf_template_pages (
  id uuid NOT NULL DEFAULT gen_random_uuid(),
  template_id uuid NOT NULL REFERENCES public.pdf_templates(id) ON DELETE CASCADE,
  page_order integer NOT NULL DEFAULT 0,
  page_type text NOT NULL DEFAULT 'design'
    CHECK (page_type = ANY (ARRAY['design'::text, 'calculation_result'::text])),
  background_color text DEFAULT '#FFFFFF',
  elements jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamp with time zone DEFAULT now(),
  CONSTRAINT pdf_template_pages_pkey PRIMARY KEY (id)
);

CREATE INDEX IF NOT EXISTS idx_pdf_pages_template
  ON public.pdf_template_pages(template_id, page_order);

-- 3. Bucket storage untuk gambar/aset yang di-upload ke template
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('pdf-assets', 'pdf-assets', true, 10485760,
        ARRAY['image/jpeg','image/png','image/webp','image/svg+xml','application/pdf'])
ON CONFLICT (id) DO UPDATE SET file_size_limit = 10485760;

-- 4. RLS tabel
ALTER TABLE public.pdf_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pdf_template_pages ENABLE ROW LEVEL SECURITY;

-- Postgres tidak punya CREATE POLICY IF NOT EXISTS, jadi tiap policy
-- di-drop dulu supaya file ini aman dijalankan berulang kali.
DROP POLICY IF EXISTS "Authenticated can view templates" ON public.pdf_templates;
DROP POLICY IF EXISTS "Admin can insert templates" ON public.pdf_templates;
DROP POLICY IF EXISTS "Admin can update templates" ON public.pdf_templates;
DROP POLICY IF EXISTS "Admin can delete templates" ON public.pdf_templates;

DROP POLICY IF EXISTS "Authenticated can view template pages" ON public.pdf_template_pages;
DROP POLICY IF EXISTS "Admin can insert template pages" ON public.pdf_template_pages;
DROP POLICY IF EXISTS "Admin can update template pages" ON public.pdf_template_pages;
DROP POLICY IF EXISTS "Admin can delete template pages" ON public.pdf_template_pages;

-- Semua user yang login (admin & agent) boleh membaca template.
-- Agent butuh ini untuk memilih template saat export PDF.
CREATE POLICY "Authenticated can view templates"
  ON public.pdf_templates FOR SELECT USING (auth.role() = 'authenticated');

CREATE POLICY "Authenticated can view template pages"
  ON public.pdf_template_pages FOR SELECT USING (auth.role() = 'authenticated');

-- Hanya admin yang boleh membuat/mengubah/menghapus template
CREATE POLICY "Admin can insert templates"
  ON public.pdf_templates FOR INSERT
  WITH CHECK (EXISTS (SELECT 1 FROM public.profiles WHERE profiles.id = auth.uid() AND profiles.role = 'admin'));

CREATE POLICY "Admin can update templates"
  ON public.pdf_templates FOR UPDATE
  USING (EXISTS (SELECT 1 FROM public.profiles WHERE profiles.id = auth.uid() AND profiles.role = 'admin'));

CREATE POLICY "Admin can delete templates"
  ON public.pdf_templates FOR DELETE
  USING (EXISTS (SELECT 1 FROM public.profiles WHERE profiles.id = auth.uid() AND profiles.role = 'admin'));

CREATE POLICY "Admin can insert template pages"
  ON public.pdf_template_pages FOR INSERT
  WITH CHECK (EXISTS (SELECT 1 FROM public.profiles WHERE profiles.id = auth.uid() AND profiles.role = 'admin'));

CREATE POLICY "Admin can update template pages"
  ON public.pdf_template_pages FOR UPDATE
  USING (EXISTS (SELECT 1 FROM public.profiles WHERE profiles.id = auth.uid() AND profiles.role = 'admin'));

CREATE POLICY "Admin can delete template pages"
  ON public.pdf_template_pages FOR DELETE
  USING (EXISTS (SELECT 1 FROM public.profiles WHERE profiles.id = auth.uid() AND profiles.role = 'admin'));

-- 5. RLS storage untuk bucket pdf-assets
-- Nama policy diberi prefix supaya tidak bentrok dengan policy bucket
-- lain (avatars, LMS) — nama policy harus unik per tabel storage.objects.
DROP POLICY IF EXISTS "Anyone can view pdf assets" ON storage.objects;
DROP POLICY IF EXISTS "Admin can upload pdf assets" ON storage.objects;
DROP POLICY IF EXISTS "Admin can delete pdf assets" ON storage.objects;

CREATE POLICY "Anyone can view pdf assets"
  ON storage.objects FOR SELECT USING (bucket_id = 'pdf-assets');

CREATE POLICY "Admin can upload pdf assets"
  ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'pdf-assets'
    AND EXISTS (SELECT 1 FROM public.profiles WHERE profiles.id = auth.uid() AND profiles.role = 'admin')
  );

CREATE POLICY "Admin can delete pdf assets"
  ON storage.objects FOR DELETE
  USING (
    bucket_id = 'pdf-assets'
    AND EXISTS (SELECT 1 FROM public.profiles WHERE profiles.id = auth.uid() AND profiles.role = 'admin')
  );
