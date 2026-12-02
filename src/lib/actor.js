/**
 * Who a change is credited to ("Last updated by", "By", "Answered by").
 * The Superadmin is the site owner, not a committee member: the name is never stored or shown anywhere,
 * so every change the owner makes is credited to the committee as a whole.
 */
const { ROLES } = require("../config/constants");

const OWNER_LABEL = "Transport Committee";

const attribution = (user) => (user && user.role !== ROLES.SUPERADMIN && user.name ? user.name : OWNER_LABEL);

module.exports = { attribution, OWNER_LABEL };
