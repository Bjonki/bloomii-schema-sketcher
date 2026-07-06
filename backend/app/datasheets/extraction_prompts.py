"""Extraction prompts + per-role field schemas.

Each component role has a schema of fields to extract (name, category, unit,
locating keywords, and optional regex patterns for deterministic fallback). The
schema drives both the LLM extraction prompt and the offline regex extractor.
"""

from __future__ import annotations

from dataclasses import dataclass, field

from .datasheet_types import ComponentRole, DocumentType, FieldCategory


@dataclass
class FieldSpec:
    name: str
    category: FieldCategory
    unit: str = ""
    keywords: list[str] = field(default_factory=list)
    patterns: list[str] = field(default_factory=list)  # regex, first group = value


# --- reusable pattern fragments --------------------------------------------
_V_RANGE = r"(\d+(?:\.\d+)?\s*V\s*(?:to|–|-|~)\s*\d+(?:\.\d+)?\s*V)"
_V_SINGLE = r"(\d+(?:\.\d+)?\s*V)"
_MA = r"(\d+(?:\.\d+)?\s*(?:mA|A|µA|uA|nA))"
_TEMP_RANGE = r"(-?\d+\s*(?:°C|degC|C)\s*(?:to|–|-|~)\s*\+?\d+\s*(?:°C|degC|C))"
_I2C_ADDR = r"(0x[0-9A-Fa-f]{2})"


FIELD_SCHEMAS: dict[ComponentRole, list[FieldSpec]] = {
    ComponentRole.ESP32_MODULE: [
        FieldSpec("Module name", FieldCategory.PACKAGING, keywords=["module", "ESP32", "WROOM", "WROVER"]),
        FieldSpec("Supply voltage", FieldCategory.ELECTRICAL, "V", ["supply voltage", "VDD", "operating voltage"], [_V_RANGE, _V_SINGLE]),
        FieldSpec("Typical current", FieldCategory.ELECTRICAL, "mA", ["typical current", "average current"], [_MA]),
        FieldSpec("Peak current", FieldCategory.ELECTRICAL, "mA", ["peak current", "maximum current", "transmit current", "TX current"], [_MA]),
        FieldSpec("Sleep current", FieldCategory.ELECTRICAL, "µA", ["deep sleep", "sleep current", "modem sleep"], [_MA]),
        FieldSpec("Wi-Fi / BLE support", FieldCategory.INTERFACE, keywords=["Wi-Fi", "WiFi", "802.11", "Bluetooth", "BLE"]),
        FieldSpec("Antenna type", FieldCategory.LAYOUT, keywords=["PCB antenna", "IPEX", "u.fl", "chip antenna", "on-board antenna"]),
        FieldSpec("Antenna keepout guidance", FieldCategory.LAYOUT, keywords=["keep-out", "keepout", "keep out", "clearance", "no copper"]),
        FieldSpec("Recommended layout notes", FieldCategory.LAYOUT, keywords=["layout", "ground plane", "placement", "routing"]),
        FieldSpec("Strapping pins", FieldCategory.FIRMWARE, keywords=["strapping", "boot", "IO0", "GPIO0", "GPIO2", "GPIO15"]),
        FieldSpec("ADC limitations", FieldCategory.FIRMWARE, keywords=["ADC2", "ADC limitation", "ADC and Wi-Fi", "cannot be used"]),
        FieldSpec("Operating temperature", FieldCategory.ENVIRONMENTAL, "°C", ["operating temperature", "ambient temperature"], [_TEMP_RANGE]),
        FieldSpec("Package / footprint", FieldCategory.PACKAGING, keywords=["package", "footprint", "dimensions", "SMD", "castellated"]),
        FieldSpec("Certification notes", FieldCategory.COMPLIANCE, keywords=["FCC", "CE", "IC", "certified", "certification", "SRRC"]),
        FieldSpec("Programming pins", FieldCategory.FIRMWARE, keywords=["UART", "TXD", "RXD", "programming", "flash", "download"]),
    ],
    ComponentRole.REGULATOR: [
        FieldSpec("Input voltage range", FieldCategory.ELECTRICAL, "V", ["input voltage", "VIN"], [_V_RANGE, _V_SINGLE]),
        FieldSpec("Output voltage", FieldCategory.ELECTRICAL, "V", ["output voltage", "VOUT", "fixed output"], [_V_SINGLE]),
        FieldSpec("Max output current", FieldCategory.ELECTRICAL, "mA", ["output current", "maximum current", "load current"], [_MA]),
        FieldSpec("Dropout voltage", FieldCategory.ELECTRICAL, "mV", ["dropout", "VDO"], [r"(\d+(?:\.\d+)?\s*mV)", _V_SINGLE]),
        FieldSpec("Quiescent current", FieldCategory.ELECTRICAL, "µA", ["quiescent", "IQ", "ground current"], [_MA]),
        FieldSpec("Thermal resistance / package", FieldCategory.MECHANICAL, "°C/W", ["thermal resistance", "theta", "θJA", "package"], [r"(\d+(?:\.\d+)?\s*°?C/W)"]),
        FieldSpec("Recommended capacitors", FieldCategory.ELECTRICAL, "µF", ["input capacitor", "output capacitor", "bypass", "decoupling"], [r"(\d+(?:\.\d+)?\s*µF)", r"(\d+(?:\.\d+)?\s*uF)"]),
        FieldSpec("Layout notes", FieldCategory.LAYOUT, keywords=["layout", "thermal pad", "copper pour", "placement"]),
        FieldSpec("Efficiency", FieldCategory.ELECTRICAL, "%", ["efficiency", "switching"], [r"(\d+(?:\.\d+)?\s*%)"]),
        FieldSpec("Operating temperature", FieldCategory.ENVIRONMENTAL, "°C", ["operating temperature", "junction temperature"], [_TEMP_RANGE]),
    ],
    ComponentRole.TEMP_RH_SENSOR: [
        FieldSpec("Supply voltage", FieldCategory.ELECTRICAL, "V", ["supply voltage", "VDD"], [_V_RANGE, _V_SINGLE]),
        FieldSpec("Interface", FieldCategory.INTERFACE, keywords=["I2C", "I²C", "SPI", "digital", "interface"]),
        FieldSpec("I2C address", FieldCategory.INTERFACE, keywords=["I2C address", "slave address", "address"], patterns=[_I2C_ADDR]),
        FieldSpec("Accuracy", FieldCategory.ELECTRICAL, "±", ["accuracy", "±", "typical accuracy"], [r"(±\s*\d+(?:\.\d+)?\s*(?:%RH|%|°C))"]),
        FieldSpec("Operating humidity", FieldCategory.ENVIRONMENTAL, "%RH", ["humidity range", "operating humidity", "%RH"], [r"(\d+\s*(?:to|–|-)\s*\d+\s*%RH)"]),
        FieldSpec("Operating temperature", FieldCategory.ENVIRONMENTAL, "°C", ["operating temperature"], [_TEMP_RANGE]),
        FieldSpec("Condensation / handling notes", FieldCategory.ENVIRONMENTAL, keywords=["condensation", "handling", "reflow", "moisture", "MSL"]),
        FieldSpec("Package", FieldCategory.PACKAGING, keywords=["package", "DFN", "footprint", "dimensions"]),
        FieldSpec("Layout / exposure notes", FieldCategory.LAYOUT, keywords=["exposure", "airflow", "slot", "membrane", "opening", "self-heating"]),
        FieldSpec("Calibration notes", FieldCategory.ENVIRONMENTAL, keywords=["calibrated", "calibration", "factory"]),
    ],
    ComponentRole.LIGHT_SENSOR: [
        FieldSpec("Supply voltage", FieldCategory.ELECTRICAL, "V", ["supply voltage", "VDD"], [_V_RANGE, _V_SINGLE]),
        FieldSpec("Interface", FieldCategory.INTERFACE, keywords=["I2C", "I²C", "digital", "interface"]),
        FieldSpec("I2C address", FieldCategory.INTERFACE, keywords=["I2C address", "slave address"], patterns=[_I2C_ADDR]),
        FieldSpec("Lux range", FieldCategory.ELECTRICAL, "lux", ["lux", "illuminance", "range"], [r"(\d+(?:\.\d+)?\s*(?:to|–|-)\s*\d+\s*lux)"]),
        FieldSpec("Saturation / maximum", FieldCategory.ELECTRICAL, "lux", ["saturation", "maximum", "max lux", "full scale"], [r"(\d+\s*lux)"]),
        FieldSpec("Optical window guidance", FieldCategory.LAYOUT, keywords=["optical window", "aperture", "IR filter", "cover", "light pipe"]),
        FieldSpec("Package", FieldCategory.PACKAGING, keywords=["package", "footprint", "dimensions"]),
    ],
    ComponentRole.USBC_CONNECTOR: [
        FieldSpec("Footprint", FieldCategory.PACKAGING, keywords=["footprint", "PCB layout", "recommended pattern"]),
        FieldSpec("Mechanical retention", FieldCategory.MECHANICAL, keywords=["retention", "through-hole", "mounting pegs", "holes", "shield"]),
        FieldSpec("Current rating", FieldCategory.ELECTRICAL, "A", ["current rating", "rated current"], [_MA]),
        FieldSpec("Pinout", FieldCategory.INTERFACE, keywords=["pinout", "pin assignment", "VBUS", "CC1", "CC2", "GND"]),
        FieldSpec("Mounting style", FieldCategory.MECHANICAL, keywords=["SMT", "through-hole", "mid-mount", "vertical", "horizontal"]),
        FieldSpec("Datasheet drawing notes", FieldCategory.MECHANICAL, keywords=["drawing", "dimensions", "tolerance"]),
        FieldSpec("Reflow / assembly notes", FieldCategory.PACKAGING, keywords=["reflow", "assembly", "peak temperature", "profile"]),
    ],
    ComponentRole.SOIL_CONNECTOR: [
        FieldSpec("Pin count", FieldCategory.INTERFACE, keywords=["positions", "pins", "poles", "way", "circuits"], patterns=[r"(\d+)\s*(?:pin|position|pole|way)"]),
        FieldSpec("Current rating", FieldCategory.ELECTRICAL, "A", ["current rating", "rated current"], [_MA]),
        FieldSpec("Voltage rating", FieldCategory.ELECTRICAL, "V", ["voltage rating", "rated voltage"], [_V_SINGLE]),
        FieldSpec("Environmental rating", FieldCategory.ENVIRONMENTAL, keywords=["IP", "sealed", "waterproof", "ingress"]),
        FieldSpec("Mating cycles", FieldCategory.MECHANICAL, keywords=["mating cycles", "durability", "insertions"], patterns=[r"(\d[\d,]*)\s*(?:mating|cycles)"]),
        FieldSpec("Panel mount / strain relief", FieldCategory.MECHANICAL, keywords=["panel mount", "strain relief", "cable", "locking"]),
        FieldSpec("Footprint", FieldCategory.PACKAGING, keywords=["footprint", "PCB", "pitch"]),
    ],
}

# Roles that share the environmental-sensor schema.
FIELD_SCHEMAS[ComponentRole.ENVIRONMENTAL_SENSOR] = FIELD_SCHEMAS[ComponentRole.TEMP_RH_SENSOR]
FIELD_SCHEMAS[ComponentRole.CONNECTOR] = FIELD_SCHEMAS[ComponentRole.SOIL_CONNECTOR]

# Role/document-type guessing keywords (used when the user does not assign one).
ROLE_HINTS: dict[ComponentRole, list[str]] = {
    ComponentRole.ESP32_MODULE: ["esp32", "wroom", "wrover", "espressif"],
    ComponentRole.REGULATOR: ["ldo", "regulator", "buck", "dc-dc", "vout", "dropout"],
    ComponentRole.TEMP_RH_SENSOR: ["humidity", "sht", "aht", "bme", "temperature/humidity", "rh"],
    ComponentRole.LIGHT_SENSOR: ["lux", "ambient light", "bh1750", "veml", "illuminance"],
    ComponentRole.USBC_CONNECTOR: ["usb-c", "usb type-c", "type-c receptacle", "vbus"],
    ComponentRole.SOIL_CONNECTOR: ["soil", "probe connector", "waterproof connector", "mating cycles"],
}

DOC_TYPE_HINTS: dict[DocumentType, list[str]] = {
    DocumentType.APP_NOTE: ["application note", "app note", "an-"],
    DocumentType.LAYOUT_GUIDE: ["layout guide", "hardware design guideline", "pcb layout"],
    DocumentType.USER_MANUAL: ["user manual", "user guide"],
    DocumentType.CERTIFICATION_DOC: ["certificate", "declaration of conformity", "fcc grant"],
}


EXTRACTION_SYSTEM = (
    "You extract hardware datasheet facts into structured fields for a greenhouse "
    "sensor platform. Rules:\n"
    "1. Extract ONLY values present in the provided text. Never invent a value.\n"
    "2. For every field give: value, unit, the source page, and a short source quote.\n"
    "3. If a field is not present, omit it — do not guess.\n"
    "4. Mark everything as unverified; a human will verify.\n"
    "5. Stay within hardware engineering. No compliance or safety guarantees."
)


def build_extraction_prompt(role: ComponentRole, part_hint: str, context: str) -> str:
    specs = FIELD_SCHEMAS.get(role, [])
    fields = "\n".join(f"- {s.name} ({s.category.value}{f', {s.unit}' if s.unit else ''})" for s in specs)
    return (
        f"Component role: {role.value}\n"
        f"Part hint: {part_hint or '(unknown)'}\n\n"
        f"Extract these fields where present:\n{fields}\n\n"
        f"Datasheet text (with [page N] markers):\n{context}\n\n"
        "Return one line per found field as: FIELD | value | unit | page | \"source quote\"."
    )
