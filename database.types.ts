export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

type Table<Row, Insert, Update = Partial<Insert>> = {
  Row: Row;
  Insert: Insert;
  Update: Update;
  Relationships: [];
};

export type UniversityRow = {
  id: string;
  name: string;
  short_name: string;
  slug: string;
  sector: "private" | "public";
  active: boolean;
  allowed_email_domains: string[];
  created_at: string;
};

export type ProfileRow = {
  id: string;
  university_id: string | null;
  display_name: string;
  department: string | null;
  study_year: number | null;
  bio: string;
  avatar_path: string | null;
  is_discoverable: boolean;
  campus_connect_enabled: boolean;
  campus_connect_adult_confirmed_at: string | null;
  campus_connect_paused: boolean;
  campus_connect_consent_version: string | null;
  campus_connect_intent: "dating" | "friendship" | "meeting_people" | "open_to_connections";
  verification_status: "pending" | "verified" | "rejected";
  verified_at: string | null;
  created_at: string;
  updated_at: string;
};

export type CampusPostRow = {
  id: string;
  university_id: string;
  author_id: string;
  kind: "study_partner" | "tutoring" | "marketplace" | "need";
  title: string;
  body: string;
  subject: string | null;
  amount: number | null;
  currency: "BDT";
  item_condition: "new" | "like_new" | "good" | "fair" | null;
  deadline_at: string | null;
  location: string | null;
  status: "open" | "sold" | "solved" | "closed";
  public_visible: boolean;
  created_at: string;
  updated_at: string;
};

type PublicTables = {
  universities: Table<
    UniversityRow,
    Omit<UniversityRow, "id" | "created_at"> & {
      id?: string;
      created_at?: string;
    }
  >;
  profiles: Table<
    ProfileRow,
    Pick<ProfileRow, "id" | "display_name"> &
      Partial<
        Pick<
          ProfileRow,
          | "university_id"
          | "department"
          | "study_year"
          | "bio"
          | "avatar_path"
          | "is_discoverable"
          | "campus_connect_enabled"
          | "campus_connect_adult_confirmed_at"
          | "campus_connect_paused"
          | "campus_connect_consent_version"
          | "campus_connect_intent"
        >
      >
  >;
  campus_posts: Table<
    CampusPostRow,
    Pick<
      CampusPostRow,
      "university_id" | "author_id" | "kind" | "title" | "body"
    > &
      Partial<
        Pick<
          CampusPostRow,
          | "subject"
          | "amount"
          | "currency"
          | "item_condition"
          | "deadline_at"
          | "location"
          | "status"
          | "public_visible"
        >
      >
  >;
  post_replies: Table<
    {
      id: string;
      post_id: string;
      author_id: string;
      body: string;
      created_at: string;
    },
    { post_id: string; author_id: string; body: string }
  >;
  verification_requests: Table<
    {
      id: string;
      user_id: string;
      university_id: string;
      method: "university_email" | "student_id";
      student_email: string | null;
      document_path: string | null;
      status: "pending" | "approved" | "rejected";
      reviewed_by: string | null;
      review_note: string;
      submitted_at: string;
      reviewed_at: string | null;
    },
    {
      user_id: string;
      university_id: string;
      method: "university_email" | "student_id";
      student_email?: string | null;
      document_path?: string | null;
    },
    Partial<{
      status: "pending" | "approved" | "rejected";
      reviewed_by: string | null;
      review_note: string;
    }>
  >;
  campus_staff: Table<
    {
      university_id: string;
      user_id: string;
      role: "ambassador" | "moderator" | "admin";
      active: boolean;
      created_at: string;
    },
    {
      university_id: string;
      user_id: string;
      role: "ambassador" | "moderator" | "admin";
      active?: boolean;
    }
  >;
  conversations: Table<
    {
      id: string;
      university_id: string;
      kind: "direct" | "study_group";
      created_by: string;
      post_id: string | null;
      study_group_id: string | null;
      created_at: string;
    },
    {
      university_id: string;
      kind: "direct" | "study_group";
      created_by: string;
      post_id?: string | null;
      study_group_id?: string | null;
    }
  >;
  conversation_members: Table<
    {
      conversation_id: string;
      user_id: string;
      joined_at: string;
      last_read_at: string | null;
    },
    {
      conversation_id: string;
      user_id: string;
      last_read_at?: string | null;
    }
  >;
  messages: Table<
    {
      id: string;
      conversation_id: string;
      sender_id: string;
      body: string;
      created_at: string;
    },
    { conversation_id: string; sender_id: string; body: string }
  >;
  study_groups: Table<
    {
      id: string;
      post_id: string;
      university_id: string;
      created_by: string;
      title: string;
      subject: string | null;
      deadline_at: string | null;
      status: "open" | "closed";
      created_at: string;
    },
    {
      post_id: string;
      university_id: string;
      created_by: string;
      title: string;
      subject?: string | null;
      deadline_at?: string | null;
      status?: "open" | "closed";
    }
  >;
  study_group_members: Table<
    { group_id: string; user_id: string; joined_at: string },
    { group_id: string; user_id: string }
  >;
  student_blocks: Table<
    { blocker_id: string; blocked_id: string; created_at: string },
    { blocker_id: string; blocked_id: string }
  >;
  post_saves: Table<
    { user_id: string; post_id: string; created_at: string },
    { user_id: string; post_id: string }
  >;
  reports: Table<
    {
      id: string;
      university_id: string;
      reporter_id: string;
      target_post_id: string | null;
      target_user_id: string | null;
      reason: string;
      details: string;
      status: "pending" | "in_review" | "resolved" | "dismissed";
      assigned_to: string | null;
      resolution_note: string;
      created_at: string;
      updated_at: string;
    },
    {
      university_id: string;
      reporter_id: string;
      target_post_id?: string | null;
      target_user_id?: string | null;
      reason: string;
      details?: string;
    },
    Partial<{
      status: "pending" | "in_review" | "resolved" | "dismissed";
      assigned_to: string | null;
      resolution_note: string;
    }>
  >;
  tutoring_requests: Table<
    {
      id: string;
      post_id: string;
      requester_id: string;
      tutor_id: string;
      message: string;
      proposed_at: string | null;
      status: "pending" | "accepted" | "declined" | "cancelled";
      created_at: string;
      updated_at: string;
    },
    {
      post_id: string;
      requester_id: string;
      tutor_id: string;
      message?: string;
      proposed_at?: string | null;
    },
    Partial<{
      status: "pending" | "accepted" | "declined" | "cancelled";
    }>
  >;
  tutor_reviews: Table<
    {
      id: string;
      tutoring_request_id: string;
      reviewer_id: string;
      tutor_id: string;
      rating: number;
      review: string;
      created_at: string;
    },
    {
      tutoring_request_id: string;
      reviewer_id: string;
      tutor_id: string;
      rating: number;
      review?: string;
    }
  >;
  campus_connect_likes: Table<
    { from_user_id: string; to_user_id: string; created_at: string },
    { from_user_id: string; to_user_id: string },
    never
  >;
  campus_connect_matches: Table<
    {
      id: string;
      user_one_id: string;
      user_two_id: string;
      university_id: string;
      status: "active" | "unmatched";
      matched_at: string;
      ended_at: string | null;
    },
    never,
    never
  >;
  campus_connect_messages: Table<
    { id: string; match_id: string; sender_id: string; body: string; created_at: string },
    never,
    never
  >;
  campus_connect_passes: Table<
    { from_user_id: string; to_user_id: string; created_at: string },
    never,
    never
  >;
  campus_connect_meeting_plans: Table<
    { id: string; match_id: string; proposed_by: string; venue_name: string; venue_type: "campus_public" | "cafe" | "public_place" | "online"; proposed_at: string; note: string; status: "pending" | "accepted" | "declined" | "cancelled"; responded_by: string | null; responded_at: string | null; created_at: string; updated_at: string },
    never,
    never
  >;
  notifications: Table<
    {
      id: string;
      user_id: string;
      kind: string;
      title: string;
      body: string;
      entity_id: string | null;
      read_at: string | null;
      created_at: string;
    },
    {
      user_id: string;
      kind: string;
      title: string;
      body: string;
      entity_id?: string | null;
    },
    { read_at?: string | null }
  >;
};

export type Database = {
  public: {
    Tables: PublicTables;
    Views: {
      public_campus_activity: {
        Row: {
          id: string;
          kind: "study_partner" | "tutoring" | "marketplace" | "need";
          title: string;
          body: string;
          subject: string | null;
          created_at: string;
          university_name: string;
          university_short_name: string;
        };
        Insert: never;
        Update: never;
        Relationships: [];
      };
    };
    Functions: {
      campus_connect_get_launch_status: {
        Args: Record<string, never>;
        Returns: boolean;
      };
      campus_connect_discover: {
        Args: { result_limit?: number };
        Returns: {
          student_id: string;
          display_name: string;
          department: string | null;
          study_year: number | null;
          bio: string;
        }[];
      };
      campus_connect_like: {
        Args: { target_user_id: string };
        Returns: { is_match: boolean; created_match_id: string | null }[];
      };
      campus_connect_unmatch: {
        Args: { target_match_id: string };
        Returns: boolean;
      };
      campus_connect_send_message: {
        Args: { target_match_id: string; message_body: string };
        Returns: string;
      };
      campus_connect_set_preferences: {
        Args: { enabled: boolean; paused: boolean; adult_confirmed: boolean; consent_version: string; intent: string };
        Returns: undefined;
      };
      campus_connect_get_preferences: {
        Args: Record<string, never>;
        Returns: {
          campus_connect_enabled: boolean;
          campus_connect_paused: boolean;
          campus_connect_adult_confirmed_at: string | null;
          campus_connect_consent_version: string | null;
          campus_connect_intent: "dating" | "friendship" | "meeting_people" | "open_to_connections";
        }[];
      };
      campus_connect_pass: { Args: { target_user_id: string }; Returns: undefined };
      campus_connect_block: { Args: { target_user_id: string }; Returns: undefined };
      campus_connect_propose_meeting: { Args: { target_match_id: string; venue: string; venue_kind: string; meeting_time: string; message?: string }; Returns: string };
      campus_connect_respond_meeting: { Args: { target_plan_id: string; decision: string }; Returns: boolean };
    };
    Enums: {
      campus_staff_role: "ambassador" | "moderator" | "admin";
      campus_post_kind: "study_partner" | "tutoring" | "marketplace" | "need";
      campus_post_status: "open" | "sold" | "solved" | "closed";
    };
    CompositeTypes: Record<string, never>;
  };
};
