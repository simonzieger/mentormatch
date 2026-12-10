/**
 * Digital signature of a PDF (PAdES-style, PKCS#7 detached) with a personal certificate file (.p12 / .pfx).
 * Everything happens in the browser: the certificate file and its password are never stored or sent.
 * Libraries: @signpdf (placeholder + signing) and node-forge (reads the certificate).
 */
import { Buffer } from "buffer";
import forge from "node-forge";
import type { PDFDocument } from "pdf-lib";

export interface SignKey {
  /** The certificate file (.p12 / .pfx). */
  p12: Uint8Array;
  passphrase: string;
}

export interface SignKeyInfo {
  /** Name in the certificate (CN). */
  name: string;
  email: string;
  issuer: string;
  validFrom: Date;
  validTo: Date;
}

const binary = (bytes: Uint8Array) => {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return s;
};

/** Opens the certificate file with the password and returns who it belongs to. Throws on a wrong password. */
export function readSignKey(key: SignKey): SignKeyInfo {
  const p12 = forge.pkcs12.pkcs12FromAsn1(forge.asn1.fromDer(binary(key.p12)), key.passphrase);
  const certs = (p12.getBags({ bagType: forge.pki.oids.certBag })[forge.pki.oids.certBag] ?? [])
    .map((b) => b.cert)
    .filter((c): c is forge.pki.Certificate => !!c);
  const keys = p12.getBags({ bagType: forge.pki.oids.pkcs8ShroudedKeyBag })[forge.pki.oids.pkcs8ShroudedKeyBag] ?? [];
  if (!certs.length || !keys.length) throw new Error("The file has no certificate with a private key.");
  // The signer's own certificate is the one that is not an issuer of another one.
  const own = certs.find((c) => !certs.some((o) => o !== c && o.issuer.hash === c.subject.hash)) ?? certs[0];
  const field = (attrs: forge.pki.Certificate["subject"], name: string) => String(attrs.getField(name)?.value ?? "");
  return {
    name: field(own.subject, "CN"),
    email: field(own.subject, "E") || field(own.subject, "emailAddress"),
    issuer: field(own.issuer, "CN") || field(own.issuer, "O"),
    validFrom: own.validity.notBefore,
    validTo: own.validity.notAfter,
  };
}

/**
 * Signs the document: adds an (invisible) signature field, saves, and fills in the signature.
 * Any later change to the PDF makes the signature invalid in Acrobat and other readers.
 */
export async function signPdf(
  doc: PDFDocument,
  key: SignKey,
  info: { name: string; reason: string; location: string; contact: string },
): Promise<Uint8Array> {
  // @signpdf uses Node's Buffer; the browser gets the "buffer" package instead.
  const g = globalThis as unknown as { Buffer?: typeof Buffer };
  if (!g.Buffer) g.Buffer = Buffer;
  const [placeholderModule, signpdfModule, signerModule] = await Promise.all([
    import("@signpdf/placeholder-pdf-lib"),
    import("@signpdf/signpdf"),
    import("@signpdf/signer-p12"),
  ]);
  // The packages are CommonJS: depending on the bundler, the exports sit on the module or on `default`.
  type Any = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
  const pick = (m: Any, name: string) => m[name] ?? m.default?.[name] ?? m.default?.default?.[name];
  const pdflibAddPlaceholder = pick(placeholderModule as Any, "pdflibAddPlaceholder");
  const P12Signer = pick(signerModule as Any, "P12Signer");
  const sm = signpdfModule as Any;
  const signer = [sm.default, sm.default?.default, sm].find((x) => x && typeof x.sign === "function")
    ?? new (pick(sm, "SignPdf"))();
  pdflibAddPlaceholder({
    pdfDoc: doc,
    reason: info.reason,
    contactInfo: info.contact,
    name: info.name,
    location: info.location,
    signatureLength: 16384, // room for a certificate chain of a university CA
    appName: "MentorMatch",
  });
  const bytes = await doc.save({ useObjectStreams: false });
  const signed: Uint8Array = await signer.sign(Buffer.from(bytes), new P12Signer(Buffer.from(key.p12), { passphrase: key.passphrase }));
  return new Uint8Array(signed);
}
