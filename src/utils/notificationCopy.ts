import type { NotificationItem } from "@/types";
import { parseNotificationVariables } from "./notificationTarget";

const reportReasons: Record<string, string> = {
  SPAM: "Spam or advertising",
  ABUSIVE_LANGUAGE: "Abusive language",
  INAPPROPRIATE_CONTENT: "Inappropriate content",
  PERSONAL_INFORMATION: "Personal information",
  FAKE_REVIEW: "Fake review",
  IRRELEVANT: "Off-topic content",
  OTHER: "Other",
};

const reportTargets: Record<string, string> = {
  REVIEW: "a review",
  REVIEW_REPLY: "a review reply",
  COMMENT: "a comment",
};

/** Bản địa hóa thông điệp sinh tự động mà không làm thay đổi thông báo đã lưu hay nội dung gốc của người dùng. */
export function notificationCopy(item: NotificationItem, locale: string): { title: string; message: string } {
  const original = { title: item.title, message: item.message };
  if (!locale.startsWith("en")) return original;
  const variables = parseNotificationVariables(item);
  const read = (key: string): string => {
    const value = variables[key];
    return typeof value === "string" ? value.trim() : "";
  };
  const quoted = (name: string, fallback: string) => name ? `“${name}”` : fallback;
  const event = quoted(read("eventTitle") || item.eventTitle || "", "the event");
  const post = quoted(read("postTitle"), "the blog post");
  const count = item.aggregatedCount ?? 1;
  const actorName = read("actorName");
  const actor = count > 1
    ? actorName ? `${actorName} and ${count - 1} other ${count === 2 ? "person" : "people"}` : `${count} people`
    : actorName || "Someone";
  const organizer = read("organizerName") || item.organizerName;
  const reason = read("reason");
  const note = read("note");
  const rating = Number(variables.rating);
  const stars = count <= 1 && rating >= 1 && rating <= 5 ? ` ${rating}-star` : "";
  const edit = read("requestType").toUpperCase() === "EDIT";
  const reportedContent = reportTargets[read("targetType")] ?? "content";
  const reasonText = reason ? ` Reason: ${reason}` : "";
  const noteText = (value: string) => value ? ` Note: ${value}` : "";

  switch (item.type) {
    case "BLOG_SUBMITTED":
      return edit
        ? { title: "Blog revision awaiting review", message: `An organizer submitted an edit to ${post} for moderation.` }
        : { title: "Blog post awaiting review", message: `An organizer submitted ${post} for moderation.` };
    case "BLOG_RISK_HIGH":
      return { title: "High-risk blog submission", message: `Open the assessed revision of ${post} to review it.` };
    case "BLOG_APPROVED":
      return edit
        ? { title: "Blog revision approved", message: `Your edit to ${post} was approved and published.${noteText(reason)}` }
        : { title: "Blog post approved and published", message: `Your post ${post} was approved and published.${noteText(reason)}` };
    case "BLOG_REJECTED":
      return { title: edit ? "Blog revision rejected" : "Blog post rejected", message: `${edit ? "Your edit to" : "Your post"} ${post} was not approved.${reasonText}` };
    case "BLOG_CHANGES_REQUESTED":
      return {
        title: edit ? "Changes requested for blog revision" : "Changes requested for blog post",
        message: `${edit ? "An admin requested changes to your edit of" : "An admin requested changes to"} ${post}.${reason ? ` Request: ${reason}` : ""}`,
      };
    case "BLOG_UNPUBLISHED":
      return { title: "Blog post unpublished", message: `Your post ${post} is no longer public.${reasonText}` };
    case "BLOG_RESTORED":
      return { title: "Blog post restored", message: `Your post ${post} is public again.${noteText(reason)}` };
    case "BLOG_PUBLISHED":
      return { title: "New blog post", message: organizer ? `${organizer} published ${post}.` : `A new article is available: ${post}.` };
    case "FOLLOWED_POST_PUBLISHED":
      return { title: "New post from a profile you follow", message: `${organizer || "A profile you follow"} published ${post}.` };
    case "EVENT_SALE_SOON":
      return { title: "Tickets on sale soon", message: `Tickets for ${event} go on sale within 15 minutes.` };
    case "EVENT_SALE_OPENED":
      return { title: "Tickets now on sale", message: `You can now book tickets for ${event}.` };
    case "FOLLOWED_EVENT_SALE_UPCOMING":
      return { title: "Tickets on sale soon", message: `Tickets for ${event}${organizer ? ` by ${organizer}` : ""} go on sale within 24 hours.` };
    case "BLOG_COMMENT_CREATED":
      return { title: count > 1 ? `${count} new blog comments` : "New blog comment", message: `${actor} commented on ${post}.` };
    case "BLOG_COMMENT_REPLIED":
      return { title: count > 1 ? `${count} new replies to your comment` : "New reply to your comment", message: `${actor} replied to your comment on ${post}.` };
    case "BLOG_COMMENT_LIKED":
      return { title: count > 1 ? `${count} new likes on your comment` : "New like on your comment", message: `${actor} liked your comment on ${post}.` };
    case "REVIEW_CREATED":
      return { title: count > 1 ? `${count} new event reviews` : "New event review", message: count > 1 ? `${actor} posted reviews for ${event}.` : `${actor} posted a${stars} review for ${event}.` };
    case "REVIEW_HELPFUL":
      return { title: "Your review was marked helpful", message: `${actor} found your review of ${event} helpful.` };
    case "REVIEW_REPLIED":
      return { title: "The organizer replied to your review", message: `The organizer replied to your review of ${event}.` };
    case "EVENT_QUESTION_CREATED":
      return { title: count > 1 ? `${count} new event questions` : "New event question", message: `${actor} ${count > 1 ? "asked questions" : "asked a question"} about ${event}.` };
    case "EVENT_QUESTION_REPLIED": {
      const responder = read("official") === "true" || (!read("official") && !actorName && count === 1) ? "The organizer" : actor;
      return { title: count > 1 ? `${count} new replies to your question` : "New reply to your question", message: `${responder} answered your question about ${event}.` };
    }
    case "REVIEW_HIDDEN":
      return { title: "Your review was hidden", message: `A moderator hid your review of ${event}.${reasonText}` };
    case "REVIEW_RESTORED":
      return { title: "Your review was restored", message: `Your review of ${event} is public again.${noteText(reason)}` };
    case "REVIEW_REPLY_HIDDEN":
      return { title: "Your review reply was hidden", message: `A moderator hid your review reply for ${event}.${reasonText}` };
    case "REVIEW_REPLY_RESTORED":
      return { title: "Your review reply was restored", message: `Your review reply for ${event} is public again.${noteText(reason)}` };
    case "COMMENT_HIDDEN":
      return { title: "Your comment was hidden", message: `A moderator hid your comment.${reasonText}` };
    case "COMMENT_RESTORED":
      return { title: "Your comment was restored", message: `Your comment is public again.${noteText(reason)}` };
    case "INTERACTION_REPORT_CREATED": {
      const reportReason = reportReasons[reason];
      return { title: "New content report", message: `A user reported ${reportedContent}.${reportReason ? ` Reason: ${reportReason}.` : ""}` };
    }
    case "REPORT_RESOLVED":
      return {
        title: "Your report was resolved",
        message: (read("action").toUpperCase() === "HIDE_CONTENT"
          ? "A moderator hid the content you reported."
          : "A moderator reviewed and closed your report.") + noteText(note),
      };
    case "REVIEW_ELIGIBLE_REMINDER":
      return { title: "Share your event experience", message: `Now that ${event} has ended, you can share your experience in a review.` };
    default:
      return {
        title: original.title === "Thông báo mới" ? "New notification" : original.title,
        message: original.message === "Có thông báo mới" ? "You have a new notification."
          : original.message === "Có cập nhật mới từ hệ thống." ? "There is a new system update." : original.message,
      };
  }
}
