import type { Project, ReviewQuestion } from "@/types/schema";

/** Regenerate expert-review questions from the current project's blocks. */
export function generateReviewQuestions(project: Project): ReviewQuestion[] {
  const has = (id: string) => project.blocks.some((b) => b.id === id && b.status !== "excluded");
  const q: ReviewQuestion[] = [
    { id: "q_env", question: "What is most likely to fail in a humid greenhouse?", category: "Environment", relatedBlockIds: [] },
    { id: "q_dfm", question: "Is the board easy to assemble and debug?", category: "DFM", relatedBlockIds: [] },
    { id: "q_scope", question: "What should be removed before manufacture?", category: "Scope", relatedBlockIds: [] },
    { id: "q_proto", question: "Is this suitable for a 5–10 board prototype run?", category: "Prototype", relatedBlockIds: [] },
    { id: "q_compliance", question: "What could create CE/RoHS/commercialisation issues later?", category: "Compliance", relatedBlockIds: [] },
  ];
  if (has("esp32")) {
    q.push({ id: "q_mcu", question: "Is the ESP32 module choice appropriate?", category: "Compute", relatedBlockIds: ["esp32"] });
    q.push({ id: "q_ant", question: "Is the antenna placement likely to work in the enclosure?", category: "RF", relatedBlockIds: ["esp32"] });
  }
  if (has("usb_power")) q.push({ id: "q_usb", question: "Is USB-C power implemented correctly?", category: "Power", relatedBlockIds: ["usb_power"] });
  if (has("regulator")) q.push({ id: "q_reg", question: "Is the 3.3V regulator sized for ESP32 Wi-Fi peaks?", category: "Power", relatedBlockIds: ["regulator"] });
  if (has("temp_humidity")) q.push({ id: "q_temp", question: "Are temp/humidity sensor placement and protection sensible?", category: "Sensing", relatedBlockIds: ["temp_humidity"] });
  if (has("light_sensor")) q.push({ id: "q_light", question: "Is the light sensor worth including in Rev 0.1?", category: "Sensing", relatedBlockIds: ["light_sensor"] });
  if (has("soil_protection")) q.push({ id: "q_soil", question: "Is the soil probe input protected enough?", category: "Analog", relatedBlockIds: ["soil_protection"] });
  if (has("soil_connector")) q.push({ id: "q_conn", question: "What connector should be used for pilot soil probes?", category: "Mechanical", relatedBlockIds: ["soil_connector"] });
  if (has("test_points")) q.push({ id: "q_tp", question: "Are there enough test points?", category: "Debug", relatedBlockIds: ["test_points"] });
  return q;
}
