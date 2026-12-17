import { ownerIdentityClause, ownerIdentityLabel, ownerDesignation, storedOwnerDocumentType } from "./owner-documents";
import { updateOwnerWordingInWordXml } from "./owner-template-wording";
import Docxtemplater from "docxtemplater";
import PizZip from "pizzip";
import type { Contract } from "./contracts";
import { contractExpirationDate, validityInWords, validityUnitLabel } from "./contract-validity";
import type { AdvisorProfile } from "./users";
import type { ContractTemplateVersion } from "./contract-templates";
import { CURRENCY_NAMES, CURRENCY_SYMBOLS, type Currency } from "./contract-types";

const value = (record: Record<string, string>, key: string) => record[key] ?? "";
const uppercaseName = (name: string) => name.toLocaleUpperCase("es-BO");

/** Docxtemplater's default parser treats dotted tags as literal property names. */
const nestedTagParser = (tag: string) => ({
  get(scope: Record<string, unknown> | string | number | boolean | null | undefined) {
    return tag.split(".").reduce<unknown>((current, key) => {
      if (current && typeof current === "object") return (current as Record<string, unknown>)[key];
      return undefined;
    }, scope);
  },
});

export function buildContractTemplateData(contract: Contract) {
  const sourceExtras = contract.extras ?? {};
  const extras: Record<string, string> = {
    ...sourceExtras,
    ...(sourceExtras.owner2Name ? { owner2Name: uppercaseName(sourceExtras.owner2Name) } : {}),
  };
  const profile: Partial<AdvisorProfile> = contract.asesorProfileSnapshot ?? {};
  const currency = contract.moneda as Currency;
  const currencyName = contract.monedaNombre ?? CURRENCY_NAMES[currency] ?? contract.moneda;
  const currencySymbol = contract.monedaSimbolo ?? CURRENCY_SYMBOLS[currency] ?? contract.moneda;
  const amount = new Intl.NumberFormat("es-BO", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(contract.monto);
  const parsedDate = new Date(`${contract.fecha}T12:00:00`);
  const dateLong = Number.isNaN(parsedDate.getTime()) ? contract.fecha : parsedDate.toLocaleDateString("es-BO", { day: "numeric", month: "long", year: "numeric" });
  const owner1 = {
    fullName: uppercaseName(contract.cliente),
    identityNumber: contract.clienteDoc,
    identityLabel: ownerIdentityLabel(storedOwnerDocumentType(extras.owner1DocumentType, contract.clienteDoc), contract.clienteDoc, value(extras, "owner1IssuedIn")),
    identityClause: ownerIdentityClause(storedOwnerDocumentType(extras.owner1DocumentType, contract.clienteDoc), contract.clienteDoc, value(extras, "owner1IssuedIn")),
    identityIssuedIn: value(extras, "owner1IssuedIn"),
    address: value(extras, "owner1Address"),
    email: value(extras, "owner1Email"),
    whatsapp: value(extras, "owner1Whatsapp"),
  };
  const owner2 = {
    fullName: uppercaseName(value(extras, "owner2Name")),
    identityNumber: value(extras, "owner2IdentityNumber"),
    identityLabel: ownerIdentityLabel(storedOwnerDocumentType(extras.owner2DocumentType, value(extras, "owner2IdentityNumber")), value(extras, "owner2IdentityNumber"), value(extras, "owner2IssuedIn")),
    identityClause: ownerIdentityClause(storedOwnerDocumentType(extras.owner2DocumentType, value(extras, "owner2IdentityNumber")), value(extras, "owner2IdentityNumber"), value(extras, "owner2IssuedIn")),
    identityIssuedIn: value(extras, "owner2IssuedIn"),
    address: value(extras, "owner2Address"),
    email: value(extras, "owner2Email"),
    whatsapp: value(extras, "owner2Whatsapp"),
  };
  const owners = [
    { ...owner1, number: "1" },
    ...(owner2.fullName.trim() ? [{ ...owner2, number: "2" }] : []),
    ...(contract.additionalOwners ?? []).map((owner, index) => ({ ...owner, identityLabel: ownerIdentityLabel(storedOwnerDocumentType(owner.documentType, owner.identityNumber), owner.identityNumber, owner.identityIssuedIn), identityClause: ownerIdentityClause(storedOwnerDocumentType(owner.documentType, owner.identityNumber), owner.identityNumber, owner.identityIssuedIn), fullName: uppercaseName(owner.fullName), email: "", whatsapp: "", number: String(index + 3) })),
  ];
  const property = {
    reference: contract.propiedad,
    name: value(extras, "ruralPropertyName"),
    class: value(extras, "ruralPropertyClass"),
    activity: value(extras, "ruralActivity"),
    department: value(extras, "department"),
    province: value(extras, "province"),
    municipality: value(extras, "municipality"),
    hectares: value(extras, "hectares"),
    executorialTitle: value(extras, "executorialTitle"),
    cadastralPlan: value(extras, "cadastralPlan"),
    registry: value(extras, "propertyRegistry"),
    cadastralCertificate: value(extras, "cadastralCertificate"),
    zone: value(extras, "propertyZone"),
    uv: value(extras, "propertyUv"),
    block: value(extras, "propertyBlock"),
    lot: value(extras, "propertyLot"),
    type: value(extras, "propertyType"),
    address: value(extras, "propertyAddress"),
    landArea: value(extras, "landArea"),
    builtArea: value(extras, "builtArea"),
    bedroomCount: value(extras, "bedroomCount"),
    suiteCount: value(extras, "suiteCount"),
    otherDetails: value(extras, "propertyOtherDetails"),
    liens: value(extras, "propertyLiens"),
  };
  const advisor = {
    fullName: uppercaseName(profile.fullName ?? contract.asesorNombre),
    identityNumber: profile.identityNumber ?? "",
    identityIssuedIn: profile.identityIssuedIn ?? "",
    address: profile.address ?? "",
    mobile: profile.mobile ?? "",
    whatsapp: profile.whatsapp ?? "",
    email: profile.email ?? "",
  };
  const contractData = {
    id: contract.id,
    type: contract.tipo,
    amount: amount,
    amountNumeric: contract.monto,
    amountInWords: value(extras, "amountInWords"),
    amountPerHectare: value(extras, "pricePerHectare"),
    currency: contract.moneda,
    currencyName,
    currencySymbol,
    date: dateLong,
    dateRaw: contract.fecha,
    validityNumeric: contract.vigenciaCantidad ?? "",
    validityUnit: contract.vigenciaCantidad && contract.vigenciaUnidad ? validityUnitLabel(contract.vigenciaCantidad, contract.vigenciaUnidad) : "",
    validityInWords: contract.vigenciaEnPalabras || (contract.vigenciaCantidad && contract.vigenciaUnidad ? validityInWords(contract.vigenciaCantidad, contract.vigenciaUnidad) : ""),
    expirationDate: contractExpirationDate(contract.fecha, contract.vigenciaCantidad, contract.vigenciaUnidad) ?? "",
    commission: contract.comision,
    status: contract.estado,
  };

  return {
    owner1,
    owner2,
    owners,
    ownerDesignation: ownerDesignation(owners.length),
    property,
    advisor,
    contract: contractData,
    client: { name: uppercaseName(contract.cliente), document: contract.clienteDoc },
    propertyName: contract.propiedad,
    amount,
    currency: contract.moneda,
    currencyName,
    currencySymbol,
    date: dateLong,
    extras,
  };
}

export function renderContractDocx(contract: Contract, template: ContractTemplateVersion) {
  if (!template.contentBase64) throw new Error("La versión seleccionada no contiene un documento Word.");
  const binary = Buffer.from(template.contentBase64, "base64");
  const zip = new PizZip(binary);
  for (const filename of Object.keys(zip.files)) {
    if (!/^word\/(?:document|header\d+|footer\d+)\.xml$/.test(filename)) continue;
    const source = zip.file(filename)?.asText();
    if (source) zip.file(filename, updateOwnerWordingInWordXml(source));
  }
  const doc = new Docxtemplater(zip, {
    paragraphLoop: true,
    linebreaks: true,
    nullGetter: () => "",
    delimiters: { start: "{{", end: "}}" },
    parser: nestedTagParser,
  });
  doc.render(buildContractTemplateData(contract));
  return doc.toBuffer();
}
