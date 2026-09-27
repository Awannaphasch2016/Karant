// GENERATED FILE — do not edit by hand.
// Regenerate with: npm run db:types
// Source: the live `public` schema, i.e. supabase/migrations/0001–0006.

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      ai_settings: {
        Row: {
          component_id: string
          model_id: string
          note: string | null
          org_id: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          component_id: string
          model_id: string
          note?: string | null
          org_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          component_id?: string
          model_id?: string
          note?: string | null
          org_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ai_settings_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_settings_audit: {
        Row: {
          action: string
          actor_id: string | null
          component_id: string
          created_at: string
          from_model: string | null
          id: number
          org_id: string
          to_model: string | null
        }
        Insert: {
          action: string
          actor_id?: string | null
          component_id: string
          created_at?: string
          from_model?: string | null
          id?: never
          org_id: string
          to_model?: string | null
        }
        Update: {
          action?: string
          actor_id?: string | null
          component_id?: string
          created_at?: string
          from_model?: string | null
          id?: never
          org_id?: string
          to_model?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ai_settings_audit_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
        ]
      }
      asks: {
        Row: {
          answer: Json | null
          answered_at: string | null
          answered_by: string | null
          body_r2_key: string | null
          client_id: string
          created_at: string
          deadline: string
          decision_point: string | null
          headline: string
          id: string
          lookup_audit: Json | null
          options: Json
          org_id: string
          precedent: Json | null
          project_id: string
          reason: string
          recommended_option_id: string | null
          risk_keys: string[]
          run_id: string
          state: string
        }
        Insert: {
          answer?: Json | null
          answered_at?: string | null
          answered_by?: string | null
          body_r2_key?: string | null
          client_id: string
          created_at?: string
          deadline?: string
          decision_point?: string | null
          headline: string
          id?: string
          lookup_audit?: Json | null
          options?: Json
          org_id: string
          precedent?: Json | null
          project_id: string
          reason: string
          recommended_option_id?: string | null
          risk_keys?: string[]
          run_id: string
          state?: string
        }
        Update: {
          answer?: Json | null
          answered_at?: string | null
          answered_by?: string | null
          body_r2_key?: string | null
          client_id?: string
          created_at?: string
          deadline?: string
          decision_point?: string | null
          headline?: string
          id?: string
          lookup_audit?: Json | null
          options?: Json
          org_id?: string
          precedent?: Json | null
          project_id?: string
          reason?: string
          recommended_option_id?: string | null
          risk_keys?: string[]
          run_id?: string
          state?: string
        }
        Relationships: [
          {
            foreignKeyName: "asks_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "asks_org_id_project_id_fkey"
            columns: ["org_id", "project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "asks_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "runs"
            referencedColumns: ["id"]
          },
        ]
      }
      chain_outbox: {
        Row: {
          attempts: number
          claimed_at: string | null
          claimed_by: string | null
          created_at: string
          failed_at: string | null
          id: number
          last_error: string | null
          org_id: string
          reason: string
          run_id: string
          sent_at: string | null
        }
        Insert: {
          attempts?: number
          claimed_at?: string | null
          claimed_by?: string | null
          created_at?: string
          failed_at?: string | null
          id?: never
          last_error?: string | null
          org_id: string
          reason: string
          run_id: string
          sent_at?: string | null
        }
        Update: {
          attempts?: number
          claimed_at?: string | null
          claimed_by?: string | null
          created_at?: string
          failed_at?: string | null
          id?: never
          last_error?: string | null
          org_id?: string
          reason?: string
          run_id?: string
          sent_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "chain_outbox_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chain_outbox_org_id_run_id_fkey"
            columns: ["org_id", "run_id"]
            isOneToOne: false
            referencedRelation: "runs"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "chain_outbox_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "runs"
            referencedColumns: ["id"]
          },
        ]
      }
      chunks: {
        Row: {
          anchor: Json
          anchor_kind: string
          char_length: number | null
          citable: boolean
          content_hash: string | null
          created_at: string
          document_id: string
          embedding: string | null
          embedding_model: string
          fts: unknown
          id: number
          lang: string
          ordinal: number
          org_id: string
          page_index: number | null
          project_id: string
          quality_flag: string | null
          sensitivity: number
          text: string
          text_seg: string | null
          token_count: number | null
        }
        Insert: {
          anchor?: Json
          anchor_kind: string
          char_length?: number | null
          citable?: boolean
          content_hash?: string | null
          created_at?: string
          document_id: string
          embedding?: string | null
          embedding_model?: string
          fts?: unknown
          id?: never
          lang?: string
          ordinal: number
          org_id: string
          page_index?: number | null
          project_id: string
          quality_flag?: string | null
          sensitivity?: number
          text: string
          text_seg?: string | null
          token_count?: number | null
        }
        Update: {
          anchor?: Json
          anchor_kind?: string
          char_length?: number | null
          citable?: boolean
          content_hash?: string | null
          created_at?: string
          document_id?: string
          embedding?: string | null
          embedding_model?: string
          fts?: unknown
          id?: never
          lang?: string
          ordinal?: number
          org_id?: string
          page_index?: number | null
          project_id?: string
          quality_flag?: string | null
          sensitivity?: number
          text?: string
          text_seg?: string | null
          token_count?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "chunks_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "chunks_org_id_project_id_fkey"
            columns: ["org_id", "project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["org_id", "id"]
          },
        ]
      }
      clients: {
        Row: {
          created_at: string
          id: string
          name: string
          org_id: string
          slug: string
        }
        Insert: {
          created_at?: string
          id?: string
          name: string
          org_id: string
          slug: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          org_id?: string
          slug?: string
        }
        Relationships: [
          {
            foreignKeyName: "clients_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
        ]
      }
      corrections: {
        Row: {
          anchor: Json
          caused_by: string | null
          closed_on: string | null
          created_at: string
          discipline: string | null
          document_id: string
          fix_method: string | null
          id: number
          module: string | null
          org_id: string
          project_id: string
          raised_by: string | null
          raised_on: string | null
          ref: string | null
          sensitivity: number
          severity: string | null
          source_confidence: number | null
          summary: string
        }
        Insert: {
          anchor?: Json
          caused_by?: string | null
          closed_on?: string | null
          created_at?: string
          discipline?: string | null
          document_id: string
          fix_method?: string | null
          id?: never
          module?: string | null
          org_id: string
          project_id: string
          raised_by?: string | null
          raised_on?: string | null
          ref?: string | null
          sensitivity?: number
          severity?: string | null
          source_confidence?: number | null
          summary: string
        }
        Update: {
          anchor?: Json
          caused_by?: string | null
          closed_on?: string | null
          created_at?: string
          discipline?: string | null
          document_id?: string
          fix_method?: string | null
          id?: never
          module?: string | null
          org_id?: string
          project_id?: string
          raised_by?: string | null
          raised_on?: string | null
          ref?: string | null
          sensitivity?: number
          severity?: string | null
          source_confidence?: number | null
          summary?: string
        }
        Relationships: [
          {
            foreignKeyName: "corrections_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "corrections_org_id_project_id_fkey"
            columns: ["org_id", "project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["org_id", "id"]
          },
        ]
      }
      cost_lines: {
        Row: {
          amount_thb: number | null
          anchor: Json
          category: string | null
          created_at: string
          document_id: string
          headcount: number | null
          id: number
          inconsistent: boolean
          months: number | null
          note: string | null
          org_id: string
          project_id: string
          rate_thb: number | null
          role: string | null
          sensitivity: number
          source_confidence: number | null
        }
        Insert: {
          amount_thb?: number | null
          anchor?: Json
          category?: string | null
          created_at?: string
          document_id: string
          headcount?: number | null
          id?: never
          inconsistent?: boolean
          months?: number | null
          note?: string | null
          org_id: string
          project_id: string
          rate_thb?: number | null
          role?: string | null
          sensitivity?: number
          source_confidence?: number | null
        }
        Update: {
          amount_thb?: number | null
          anchor?: Json
          category?: string | null
          created_at?: string
          document_id?: string
          headcount?: number | null
          id?: never
          inconsistent?: boolean
          months?: number | null
          note?: string | null
          org_id?: string
          project_id?: string
          rate_thb?: number | null
          role?: string | null
          sensitivity?: number
          source_confidence?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "cost_lines_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cost_lines_org_id_project_id_fkey"
            columns: ["org_id", "project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["org_id", "id"]
          },
        ]
      }
      decisions: {
        Row: {
          artifact_r2_key: string | null
          ask_id: string | null
          client_id: string
          created_at: string
          decision_point: string | null
          display_no: number
          id: string
          options: Json
          org_id: string
          outcome: string | null
          project_id: string
          question: string
          rationale: string | null
          resolved_at: string | null
          resolved_by_user_id: string | null
          risk_key: string
          run_id: string | null
          slug: string
          status: string
          superseded_by: string | null
          valid_from: string | null
          valid_until: string | null
        }
        Insert: {
          artifact_r2_key?: string | null
          ask_id?: string | null
          client_id: string
          created_at?: string
          decision_point?: string | null
          display_no: number
          id?: string
          options?: Json
          org_id: string
          outcome?: string | null
          project_id: string
          question: string
          rationale?: string | null
          resolved_at?: string | null
          resolved_by_user_id?: string | null
          risk_key?: string
          run_id?: string | null
          slug: string
          status?: string
          superseded_by?: string | null
          valid_from?: string | null
          valid_until?: string | null
        }
        Update: {
          artifact_r2_key?: string | null
          ask_id?: string | null
          client_id?: string
          created_at?: string
          decision_point?: string | null
          display_no?: number
          id?: string
          options?: Json
          org_id?: string
          outcome?: string | null
          project_id?: string
          question?: string
          rationale?: string | null
          resolved_at?: string | null
          resolved_by_user_id?: string | null
          risk_key?: string
          run_id?: string | null
          slug?: string
          status?: string
          superseded_by?: string | null
          valid_from?: string | null
          valid_until?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "decisions_ask_id_fkey"
            columns: ["ask_id"]
            isOneToOne: false
            referencedRelation: "asks"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "decisions_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "decisions_org_id_project_id_fkey"
            columns: ["org_id", "project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "decisions_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "runs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "decisions_superseded_by_fkey"
            columns: ["superseded_by"]
            isOneToOne: false
            referencedRelation: "decisions"
            referencedColumns: ["id"]
          },
        ]
      }
      defects: {
        Row: {
          anchor: Json
          assignee_kind: string | null
          created_at: string
          document_id: string
          id: number
          module: string | null
          org_id: string
          priority: string | null
          project_id: string
          ref: string | null
          sensitivity: number
          source_confidence: number | null
          status: string | null
          summary: string
          surface: string | null
        }
        Insert: {
          anchor?: Json
          assignee_kind?: string | null
          created_at?: string
          document_id: string
          id?: never
          module?: string | null
          org_id: string
          priority?: string | null
          project_id: string
          ref?: string | null
          sensitivity?: number
          source_confidence?: number | null
          status?: string | null
          summary: string
          surface?: string | null
        }
        Update: {
          anchor?: Json
          assignee_kind?: string | null
          created_at?: string
          document_id?: string
          id?: never
          module?: string | null
          org_id?: string
          priority?: string | null
          project_id?: string
          ref?: string | null
          sensitivity?: number
          source_confidence?: number | null
          status?: string | null
          summary?: string
          surface?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "defects_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "defects_org_id_project_id_fkey"
            columns: ["org_id", "project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["org_id", "id"]
          },
        ]
      }
      doc_type_labels: {
        Row: {
          commercial: boolean
          doc_type: string
          label_en: string
          label_th: string | null
        }
        Insert: {
          commercial?: boolean
          doc_type: string
          label_en: string
          label_th?: string | null
        }
        Update: {
          commercial?: boolean
          doc_type?: string
          label_en?: string
          label_th?: string | null
        }
        Relationships: []
      }
      document_findings: {
        Row: {
          advice: string | null
          created_at: string
          document_id: string
          id: number
          kind: string
          occurrences: number
          org_id: string
          sample: string
        }
        Insert: {
          advice?: string | null
          created_at?: string
          document_id: string
          id?: number
          kind: string
          occurrences?: number
          org_id: string
          sample: string
        }
        Update: {
          advice?: string | null
          created_at?: string
          document_id?: string
          id?: number
          kind?: string
          occurrences?: number
          org_id?: string
          sample?: string
        }
        Relationships: [
          {
            foreignKeyName: "document_findings_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "document_findings_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
        ]
      }
      documents: {
        Row: {
          attempts: number
          claimed_at: string | null
          created_at: string
          created_by: string | null
          doc_type: string
          embedded_at: string | null
          extraction_confidence: number | null
          extractor: string | null
          extractor_version: string
          filename: string
          fragment_note: string | null
          has_docx_twin: string | null
          has_text_layer: boolean | null
          id: string
          image_count: number | null
          is_fragment: boolean
          last_error: string | null
          mime: string | null
          org_id: string
          origin: string
          page_count: number | null
          parent_archive_id: string | null
          project_id: string
          sensitivity: number
          sha256: string | null
          size_bytes: number | null
          source_type: string
          status: string
          storage_key: string | null
          tags: string[]
          thai_glyph_corrupt: boolean
          title: string | null
        }
        Insert: {
          attempts?: number
          claimed_at?: string | null
          created_at?: string
          created_by?: string | null
          doc_type?: string
          embedded_at?: string | null
          extraction_confidence?: number | null
          extractor?: string | null
          extractor_version?: string
          filename: string
          fragment_note?: string | null
          has_docx_twin?: string | null
          has_text_layer?: boolean | null
          id?: string
          image_count?: number | null
          is_fragment?: boolean
          last_error?: string | null
          mime?: string | null
          org_id: string
          origin?: string
          page_count?: number | null
          parent_archive_id?: string | null
          project_id: string
          sensitivity?: number
          sha256?: string | null
          size_bytes?: number | null
          source_type?: string
          status?: string
          storage_key?: string | null
          tags?: string[]
          thai_glyph_corrupt?: boolean
          title?: string | null
        }
        Update: {
          attempts?: number
          claimed_at?: string | null
          created_at?: string
          created_by?: string | null
          doc_type?: string
          embedded_at?: string | null
          extraction_confidence?: number | null
          extractor?: string | null
          extractor_version?: string
          filename?: string
          fragment_note?: string | null
          has_docx_twin?: string | null
          has_text_layer?: boolean | null
          id?: string
          image_count?: number | null
          is_fragment?: boolean
          last_error?: string | null
          mime?: string | null
          org_id?: string
          origin?: string
          page_count?: number | null
          parent_archive_id?: string | null
          project_id?: string
          sensitivity?: number
          sha256?: string | null
          size_bytes?: number | null
          source_type?: string
          status?: string
          storage_key?: string | null
          tags?: string[]
          thai_glyph_corrupt?: boolean
          title?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "documents_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documents_org_id_project_id_fkey"
            columns: ["org_id", "project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "documents_parent_archive_id_fkey"
            columns: ["parent_archive_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
        ]
      }
      email_template_history: {
        Row: {
          action: string
          changed_at: string
          changed_by: string | null
          html: string | null
          id: number
          key: string
          org_id: string
          subject: string | null
        }
        Insert: {
          action: string
          changed_at?: string
          changed_by?: string | null
          html?: string | null
          id?: never
          key: string
          org_id: string
          subject?: string | null
        }
        Update: {
          action?: string
          changed_at?: string
          changed_by?: string | null
          html?: string | null
          id?: never
          key?: string
          org_id?: string
          subject?: string | null
        }
        Relationships: []
      }
      email_templates: {
        Row: {
          html: string
          key: string
          org_id: string
          subject: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          html: string
          key: string
          org_id: string
          subject: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          html?: string
          key?: string
          org_id?: string
          subject?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "email_templates_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
        ]
      }
      email_test_sends: {
        Row: {
          id: number
          org_id: string
          sent_at: string
          template_key: string
          user_id: string
        }
        Insert: {
          id?: never
          org_id: string
          sent_at?: string
          template_key: string
          user_id: string
        }
        Update: {
          id?: never
          org_id?: string
          sent_at?: string
          template_key?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "email_test_sends_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
        ]
      }
      extraction_artifacts: {
        Row: {
          bytes: number | null
          created_at: string
          extractor_version: string
          org_id: string
          page_count: number | null
          r2_key: string
          sha256: string
        }
        Insert: {
          bytes?: number | null
          created_at?: string
          extractor_version: string
          org_id: string
          page_count?: number | null
          r2_key: string
          sha256: string
        }
        Update: {
          bytes?: number | null
          created_at?: string
          extractor_version?: string
          org_id?: string
          page_count?: number | null
          r2_key?: string
          sha256?: string
        }
        Relationships: [
          {
            foreignKeyName: "extraction_artifacts_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
        ]
      }
      factory_switch: {
        Row: {
          is_open: boolean
          note: string | null
          org_id: string
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          is_open?: boolean
          note?: string | null
          org_id: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          is_open?: boolean
          note?: string | null
          org_id?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "factory_switch_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: true
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
        ]
      }
      factory_switch_audit: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          id: number
          note: string | null
          org_id: string
        }
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          id?: never
          note?: string | null
          org_id: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          id?: never
          note?: string | null
          org_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "factory_switch_audit_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
        ]
      }
      mcp_connections: {
        Row: {
          created_at: string
          expires_at: string | null
          id: string
          label: string
          last_used_at: string | null
          org_id: string
          refresh_token: string
          revoked_at: string | null
          user_id: string
        }
        Insert: {
          created_at?: string
          expires_at?: string | null
          id?: string
          label: string
          last_used_at?: string | null
          org_id: string
          refresh_token: string
          revoked_at?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          expires_at?: string | null
          id?: string
          label?: string
          last_used_at?: string | null
          org_id?: string
          refresh_token?: string
          revoked_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "mcp_connections_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
        ]
      }
      member_roles: {
        Row: {
          created_at: string
          granted_by: string | null
          org_id: string
          role_key: string
          user_id: string
        }
        Insert: {
          created_at?: string
          granted_by?: string | null
          org_id: string
          role_key: string
          user_id: string
        }
        Update: {
          created_at?: string
          granted_by?: string | null
          org_id?: string
          role_key?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "member_roles_org_id_role_key_fkey"
            columns: ["org_id", "role_key"]
            isOneToOne: false
            referencedRelation: "org_roles"
            referencedColumns: ["org_id", "key"]
          },
          {
            foreignKeyName: "member_roles_org_id_user_id_fkey"
            columns: ["org_id", "user_id"]
            isOneToOne: false
            referencedRelation: "org_members"
            referencedColumns: ["org_id", "user_id"]
          },
        ]
      }
      org_invites: {
        Row: {
          accepted_at: string | null
          accepted_by: string | null
          created_at: string
          created_by: string
          email: string
          expires_at: string
          id: string
          note: string | null
          org_id: string
          revoked_at: string | null
          revoked_by: string | null
          role: string
          token_hash: string
        }
        Insert: {
          accepted_at?: string | null
          accepted_by?: string | null
          created_at?: string
          created_by: string
          email: string
          expires_at: string
          id?: string
          note?: string | null
          org_id: string
          revoked_at?: string | null
          revoked_by?: string | null
          role: string
          token_hash: string
        }
        Update: {
          accepted_at?: string | null
          accepted_by?: string | null
          created_at?: string
          created_by?: string
          email?: string
          expires_at?: string
          id?: string
          note?: string | null
          org_id?: string
          revoked_at?: string | null
          revoked_by?: string | null
          role?: string
          token_hash?: string
        }
        Relationships: [
          {
            foreignKeyName: "org_invites_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "org_invites_org_id_role_fkey"
            columns: ["org_id", "role"]
            isOneToOne: false
            referencedRelation: "org_roles"
            referencedColumns: ["org_id", "key"]
          },
        ]
      }
      org_join_requests: {
        Row: {
          created_at: string
          decided_at: string | null
          decided_by: string | null
          id: string
          note: string | null
          org_id: string | null
          requested_role: string | null
          requested_slug: string | null
          state: string
          user_id: string
        }
        Insert: {
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          id?: string
          note?: string | null
          org_id?: string | null
          requested_role?: string | null
          requested_slug?: string | null
          state?: string
          user_id: string
        }
        Update: {
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          id?: string
          note?: string | null
          org_id?: string | null
          requested_role?: string | null
          requested_slug?: string | null
          state?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "org_join_requests_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
        ]
      }
      org_members: {
        Row: {
          created_at: string
          org_id: string
          role: string
          user_id: string
        }
        Insert: {
          created_at?: string
          org_id: string
          role?: string
          user_id: string
        }
        Update: {
          created_at?: string
          org_id?: string
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "org_members_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "org_members_role_fk"
            columns: ["org_id", "role"]
            isOneToOne: false
            referencedRelation: "org_roles"
            referencedColumns: ["org_id", "key"]
          },
        ]
      }
      org_roles: {
        Row: {
          builtin: boolean
          created_at: string
          key: string
          label: string
          min_rank: number
          org_id: string
          rank: number
          sort: number
        }
        Insert: {
          builtin?: boolean
          created_at?: string
          key: string
          label: string
          min_rank?: number
          org_id: string
          rank?: number
          sort?: number
        }
        Update: {
          builtin?: boolean
          created_at?: string
          key?: string
          label?: string
          min_rank?: number
          org_id?: string
          rank?: number
          sort?: number
        }
        Relationships: [
          {
            foreignKeyName: "org_roles_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
        ]
      }
      orgs: {
        Row: {
          created_at: string
          id: string
          monthly_usd_cap: number
          name: string
          plan: string
          rework_laps: number
          settings: Json
          slug: string
          visibility: string
        }
        Insert: {
          created_at?: string
          id?: string
          monthly_usd_cap?: number
          name: string
          plan?: string
          rework_laps?: number
          settings?: Json
          slug: string
          visibility?: string
        }
        Update: {
          created_at?: string
          id?: string
          monthly_usd_cap?: number
          name?: string
          plan?: string
          rework_laps?: number
          settings?: Json
          slug?: string
          visibility?: string
        }
        Relationships: []
      }
      payment_milestones: {
        Row: {
          accepted_on: string | null
          amount_thb: number | null
          anchor: Json
          created_at: string
          document_id: string
          due_on: string | null
          id: number
          label: string | null
          ordinal: number | null
          org_id: string
          percent: number | null
          project_id: string
          sensitivity: number
          source_confidence: number | null
          trigger_kind: string | null
        }
        Insert: {
          accepted_on?: string | null
          amount_thb?: number | null
          anchor?: Json
          created_at?: string
          document_id: string
          due_on?: string | null
          id?: never
          label?: string | null
          ordinal?: number | null
          org_id: string
          percent?: number | null
          project_id: string
          sensitivity?: number
          source_confidence?: number | null
          trigger_kind?: string | null
        }
        Update: {
          accepted_on?: string | null
          amount_thb?: number | null
          anchor?: Json
          created_at?: string
          document_id?: string
          due_on?: string | null
          id?: never
          label?: string | null
          ordinal?: number | null
          org_id?: string
          percent?: number | null
          project_id?: string
          sensitivity?: number
          source_confidence?: number | null
          trigger_kind?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "payment_milestones_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payment_milestones_org_id_project_id_fkey"
            columns: ["org_id", "project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["org_id", "id"]
          },
        ]
      }
      permission_audit: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          from_value: string | null
          id: number
          org_id: string
          project_id: string | null
          target_id: string | null
          to_value: string | null
        }
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          from_value?: string | null
          id?: never
          org_id: string
          project_id?: string | null
          target_id?: string | null
          to_value?: string | null
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          from_value?: string | null
          id?: never
          org_id?: string
          project_id?: string | null
          target_id?: string | null
          to_value?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "permission_audit_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
        ]
      }
      permission_capabilities: {
        Row: {
          area: string
          key: string
          rank_floor: number
          sort: number
        }
        Insert: {
          area: string
          key: string
          rank_floor?: number
          sort: number
        }
        Update: {
          area?: string
          key?: string
          rank_floor?: number
          sort?: number
        }
        Relationships: []
      }
      platform_admins: {
        Row: {
          created_at: string
          note: string | null
          user_id: string
        }
        Insert: {
          created_at?: string
          note?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          note?: string | null
          user_id?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          created_at: string
          email: string
          email_confirmed_at: string | null
          id: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          email: string
          email_confirmed_at?: string | null
          id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          email?: string
          email_confirmed_at?: string | null
          id?: string
          updated_at?: string
        }
        Relationships: []
      }
      project_members: {
        Row: {
          assigned_at: string
          assigned_by: string | null
          org_id: string
          project_id: string
          user_id: string
        }
        Insert: {
          assigned_at?: string
          assigned_by?: string | null
          org_id: string
          project_id: string
          user_id: string
        }
        Update: {
          assigned_at?: string
          assigned_by?: string | null
          org_id?: string
          project_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "project_members_org_id_project_id_fkey"
            columns: ["org_id", "project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["org_id", "id"]
          },
        ]
      }
      projects: {
        Row: {
          client_id: string
          contract_value_thb: number | null
          created_at: string
          decision_counter: number
          ended_on: string | null
          id: string
          name: string
          org_id: string
          repo_url: string | null
          slug: string
          started_on: string | null
          status: string
        }
        Insert: {
          client_id: string
          contract_value_thb?: number | null
          created_at?: string
          decision_counter?: number
          ended_on?: string | null
          id?: string
          name: string
          org_id: string
          repo_url?: string | null
          slug: string
          started_on?: string | null
          status?: string
        }
        Update: {
          client_id?: string
          contract_value_thb?: number | null
          created_at?: string
          decision_counter?: number
          ended_on?: string | null
          id?: string
          name?: string
          org_id?: string
          repo_url?: string | null
          slug?: string
          started_on?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "projects_org_id_client_id_fkey"
            columns: ["org_id", "client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "projects_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
        ]
      }
      provider_acknowledgements: {
        Row: {
          acknowledged_at: string
          acknowledged_by: string | null
          component_id: string
          id: number
          model_id: string
          notice_version: string
          org_id: string
          provider: string
        }
        Insert: {
          acknowledged_at?: string
          acknowledged_by?: string | null
          component_id: string
          id?: never
          model_id: string
          notice_version: string
          org_id: string
          provider: string
        }
        Update: {
          acknowledged_at?: string
          acknowledged_by?: string | null
          component_id?: string
          id?: never
          model_id?: string
          notice_version?: string
          org_id?: string
          provider?: string
        }
        Relationships: [
          {
            foreignKeyName: "provider_acknowledgements_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
        ]
      }
      question_triggers: {
        Row: {
          doc_type: string
          lang: string
          term: string
        }
        Insert: {
          doc_type: string
          lang: string
          term: string
        }
        Update: {
          doc_type?: string
          lang?: string
          term?: string
        }
        Relationships: [
          {
            foreignKeyName: "question_triggers_doc_type_fkey"
            columns: ["doc_type"]
            isOneToOne: false
            referencedRelation: "doc_type_labels"
            referencedColumns: ["doc_type"]
          },
        ]
      }
      rework_laps_audit: {
        Row: {
          actor_id: string | null
          created_at: string
          from_laps: number | null
          id: number
          org_id: string
          to_laps: number
        }
        Insert: {
          actor_id?: string | null
          created_at?: string
          from_laps?: number | null
          id?: never
          org_id: string
          to_laps: number
        }
        Update: {
          actor_id?: string | null
          created_at?: string
          from_laps?: number | null
          id?: never
          org_id?: string
          to_laps?: number
        }
        Relationships: [
          {
            foreignKeyName: "rework_laps_audit_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
        ]
      }
      risks: {
        Row: {
          anchor: Json
          category: string | null
          created_at: string
          description: string
          document_id: string
          id: number
          impact: string | null
          likelihood: string | null
          materialised: boolean
          mitigation: string | null
          org_id: string
          owner: string | null
          project_id: string
          ref: string | null
          sensitivity: number
          source_confidence: number | null
        }
        Insert: {
          anchor?: Json
          category?: string | null
          created_at?: string
          description: string
          document_id: string
          id?: never
          impact?: string | null
          likelihood?: string | null
          materialised?: boolean
          mitigation?: string | null
          org_id: string
          owner?: string | null
          project_id: string
          ref?: string | null
          sensitivity?: number
          source_confidence?: number | null
        }
        Update: {
          anchor?: Json
          category?: string | null
          created_at?: string
          description?: string
          document_id?: string
          id?: never
          impact?: string | null
          likelihood?: string | null
          materialised?: boolean
          mitigation?: string | null
          org_id?: string
          owner?: string | null
          project_id?: string
          ref?: string | null
          sensitivity?: number
          source_confidence?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "risks_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "risks_org_id_project_id_fkey"
            columns: ["org_id", "project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["org_id", "id"]
          },
        ]
      }
      role_permissions: {
        Row: {
          capability: string
          granted: boolean
          org_id: string
          role_key: string
        }
        Insert: {
          capability: string
          granted?: boolean
          org_id: string
          role_key: string
        }
        Update: {
          capability?: string
          granted?: boolean
          org_id?: string
          role_key?: string
        }
        Relationships: [
          {
            foreignKeyName: "role_permissions_capability_fkey"
            columns: ["capability"]
            isOneToOne: false
            referencedRelation: "permission_capabilities"
            referencedColumns: ["key"]
          },
          {
            foreignKeyName: "role_permissions_org_id_role_key_fkey"
            columns: ["org_id", "role_key"]
            isOneToOne: false
            referencedRelation: "org_roles"
            referencedColumns: ["org_id", "key"]
          },
        ]
      }
      run_attachments: {
        Row: {
          byte_size: number
          created_at: string
          created_by: string | null
          extract_note: string | null
          extracted_text: string | null
          filename: string
          id: string
          media_type: string
          org_id: string
          r2_key: string
          run_id: string
          sha256: string
        }
        Insert: {
          byte_size: number
          created_at?: string
          created_by?: string | null
          extract_note?: string | null
          extracted_text?: string | null
          filename: string
          id?: string
          media_type: string
          org_id: string
          r2_key: string
          run_id: string
          sha256: string
        }
        Update: {
          byte_size?: number
          created_at?: string
          created_by?: string | null
          extract_note?: string | null
          extracted_text?: string | null
          filename?: string
          id?: string
          media_type?: string
          org_id?: string
          r2_key?: string
          run_id?: string
          sha256?: string
        }
        Relationships: [
          {
            foreignKeyName: "run_attachments_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "run_attachments_org_id_run_id_fkey"
            columns: ["org_id", "run_id"]
            isOneToOne: false
            referencedRelation: "runs"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "run_attachments_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "runs"
            referencedColumns: ["id"]
          },
        ]
      }
      run_chains: {
        Row: {
          budget_usd: number
          client_id: string
          created_at: string
          created_by: string | null
          ended_at: string | null
          id: string
          obligations: Json
          org_id: string
          output_name: string | null
          plan: Json
          plan_lines: string[]
          position: number
          project_id: string
          prompt: string
          proposed_at: string | null
          questions: Json
          spend_usd: number
          status: string
        }
        Insert: {
          budget_usd?: number
          client_id: string
          created_at?: string
          created_by?: string | null
          ended_at?: string | null
          id?: string
          obligations?: Json
          org_id: string
          output_name?: string | null
          plan?: Json
          plan_lines?: string[]
          position?: number
          project_id: string
          prompt: string
          proposed_at?: string | null
          questions?: Json
          spend_usd?: number
          status?: string
        }
        Update: {
          budget_usd?: number
          client_id?: string
          created_at?: string
          created_by?: string | null
          ended_at?: string | null
          id?: string
          obligations?: Json
          org_id?: string
          output_name?: string | null
          plan?: Json
          plan_lines?: string[]
          position?: number
          project_id?: string
          prompt?: string
          proposed_at?: string | null
          questions?: Json
          spend_usd?: number
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "run_chains_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "run_chains_org_id_project_id_fkey"
            columns: ["org_id", "project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["org_id", "id"]
          },
        ]
      }
      run_events: {
        Row: {
          client_id: string
          function_id: number | null
          id: number
          org_id: string
          payload: Json
          run_id: string
          ts: string
          type: string
        }
        Insert: {
          client_id: string
          function_id?: number | null
          id?: never
          org_id: string
          payload?: Json
          run_id: string
          ts?: string
          type: string
        }
        Update: {
          client_id?: string
          function_id?: number | null
          id?: never
          org_id?: string
          payload?: Json
          run_id?: string
          ts?: string
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "run_events_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "run_events_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "runs"
            referencedColumns: ["id"]
          },
        ]
      }
      run_gates: {
        Row: {
          detail: Json
          id: number
          opened_at: string
          opened_by: string
          org_id: string
          run_id: string
          stage: number
        }
        Insert: {
          detail?: Json
          id?: never
          opened_at?: string
          opened_by: string
          org_id: string
          run_id: string
          stage: number
        }
        Update: {
          detail?: Json
          id?: never
          opened_at?: string
          opened_by?: string
          org_id?: string
          run_id?: string
          stage?: number
        }
        Relationships: [
          {
            foreignKeyName: "run_gates_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "run_gates_org_id_run_id_fkey"
            columns: ["org_id", "run_id"]
            isOneToOne: false
            referencedRelation: "runs"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "run_gates_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "runs"
            referencedColumns: ["id"]
          },
        ]
      }
      run_requirements: {
        Row: {
          area: string | null
          citations: Json
          created_at: string
          id: number
          org_id: string
          quote: string
          ref: string
          run_id: string
          title: string
          tor_clauses: string[]
        }
        Insert: {
          area?: string | null
          citations?: Json
          created_at?: string
          id?: never
          org_id: string
          quote: string
          ref: string
          run_id: string
          title: string
          tor_clauses?: string[]
        }
        Update: {
          area?: string | null
          citations?: Json
          created_at?: string
          id?: never
          org_id?: string
          quote?: string
          ref?: string
          run_id?: string
          title?: string
          tor_clauses?: string[]
        }
        Relationships: [
          {
            foreignKeyName: "run_requirements_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "run_requirements_org_id_run_id_fkey"
            columns: ["org_id", "run_id"]
            isOneToOne: false
            referencedRelation: "runs"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "run_requirements_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "runs"
            referencedColumns: ["id"]
          },
        ]
      }
      run_tests: {
        Row: {
          created_at: string
          expected: string | null
          id: number
          org_id: string
          output_excerpt: string | null
          ran_at: string | null
          ran_by: string | null
          ref: string
          requirement_id: number
          result: string
          run_id: string
          steps: string | null
          title: string
        }
        Insert: {
          created_at?: string
          expected?: string | null
          id?: never
          org_id: string
          output_excerpt?: string | null
          ran_at?: string | null
          ran_by?: string | null
          ref: string
          requirement_id: number
          result?: string
          run_id: string
          steps?: string | null
          title: string
        }
        Update: {
          created_at?: string
          expected?: string | null
          id?: never
          org_id?: string
          output_excerpt?: string | null
          ran_at?: string | null
          ran_by?: string | null
          ref?: string
          requirement_id?: number
          result?: string
          run_id?: string
          steps?: string | null
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "run_tests_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "run_tests_org_id_run_id_fkey"
            columns: ["org_id", "run_id"]
            isOneToOne: false
            referencedRelation: "runs"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "run_tests_requirement_id_fkey"
            columns: ["requirement_id"]
            isOneToOne: false
            referencedRelation: "run_requirements"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "run_tests_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "runs"
            referencedColumns: ["id"]
          },
        ]
      }
      runner_jobs: {
        Row: {
          attempts: number
          claimed_at: string | null
          created_at: string
          created_by: string | null
          ended_at: string | null
          id: string
          last_error: string | null
          log_key: string | null
          org_id: string
          run_id: string
          runner_id: string | null
          source_key: string
          state: string
          summary: Json
        }
        Insert: {
          attempts?: number
          claimed_at?: string | null
          created_at?: string
          created_by?: string | null
          ended_at?: string | null
          id?: string
          last_error?: string | null
          log_key?: string | null
          org_id: string
          run_id: string
          runner_id?: string | null
          source_key: string
          state?: string
          summary?: Json
        }
        Update: {
          attempts?: number
          claimed_at?: string | null
          created_at?: string
          created_by?: string | null
          ended_at?: string | null
          id?: string
          last_error?: string | null
          log_key?: string | null
          org_id?: string
          run_id?: string
          runner_id?: string | null
          source_key?: string
          state?: string
          summary?: Json
        }
        Relationships: [
          {
            foreignKeyName: "runner_jobs_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "runner_jobs_org_id_run_id_fkey"
            columns: ["org_id", "run_id"]
            isOneToOne: false
            referencedRelation: "runs"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "runner_jobs_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "runs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "runner_jobs_runner_id_fkey"
            columns: ["runner_id"]
            isOneToOne: false
            referencedRelation: "runners"
            referencedColumns: ["id"]
          },
        ]
      }
      runners: {
        Row: {
          created_at: string
          id: string
          label: string
          last_seen_at: string | null
          org_id: string
          refresh_token: string
          registered_by: string | null
          revoked_at: string | null
          transport: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          label: string
          last_seen_at?: string | null
          org_id: string
          refresh_token: string
          registered_by?: string | null
          revoked_at?: string | null
          transport?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          label?: string
          last_seen_at?: string | null
          org_id?: string
          refresh_token?: string
          registered_by?: string | null
          revoked_at?: string | null
          transport?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "runners_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
        ]
      }
      runs: {
        Row: {
          assignee_id: string | null
          budget_usd: number
          chain_id: string | null
          client_id: string
          created_at: string
          created_by: string | null
          current_function: number | null
          ended_at: string | null
          engine: string
          id: string
          last_event_at: string
          mode: string
          no_progress_iterations: number
          open_items: Json
          org_id: string
          output_name: string | null
          pending_ask_id: string | null
          project_id: string
          prompt: string
          segment_no: number
          spend_usd: number
          status: string
          tokens_in: number
          tokens_out: number
          wants_claude_md: boolean
          workflow_row: string | null
        }
        Insert: {
          assignee_id?: string | null
          budget_usd?: number
          chain_id?: string | null
          client_id: string
          created_at?: string
          created_by?: string | null
          current_function?: number | null
          ended_at?: string | null
          engine?: string
          id?: string
          last_event_at?: string
          mode?: string
          no_progress_iterations?: number
          open_items?: Json
          org_id: string
          output_name?: string | null
          pending_ask_id?: string | null
          project_id: string
          prompt: string
          segment_no?: number
          spend_usd?: number
          status?: string
          tokens_in?: number
          tokens_out?: number
          wants_claude_md?: boolean
          workflow_row?: string | null
        }
        Update: {
          assignee_id?: string | null
          budget_usd?: number
          chain_id?: string | null
          client_id?: string
          created_at?: string
          created_by?: string | null
          current_function?: number | null
          ended_at?: string | null
          engine?: string
          id?: string
          last_event_at?: string
          mode?: string
          no_progress_iterations?: number
          open_items?: Json
          org_id?: string
          output_name?: string | null
          pending_ask_id?: string | null
          project_id?: string
          prompt?: string
          segment_no?: number
          spend_usd?: number
          status?: string
          tokens_in?: number
          tokens_out?: number
          wants_claude_md?: boolean
          workflow_row?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "runs_chain_id_fkey"
            columns: ["chain_id"]
            isOneToOne: false
            referencedRelation: "run_chains"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "runs_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "runs_org_id_project_id_fkey"
            columns: ["org_id", "project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "runs_pending_ask_fk"
            columns: ["pending_ask_id"]
            isOneToOne: false
            referencedRelation: "asks"
            referencedColumns: ["id"]
          },
        ]
      }
      sla_terms: {
        Row: {
          anchor: Json
          created_at: string
          document_id: string
          exclusions: string | null
          fix_within_days: number | null
          id: number
          inspection_dates: string[]
          onsite_chargeable: boolean | null
          org_id: string
          project_id: string
          renewal_solicit_on: string | null
          sensitivity: number
          source_confidence: number | null
          void_conditions: string | null
          warranty_from: string | null
          warranty_to: string | null
        }
        Insert: {
          anchor?: Json
          created_at?: string
          document_id: string
          exclusions?: string | null
          fix_within_days?: number | null
          id?: never
          inspection_dates?: string[]
          onsite_chargeable?: boolean | null
          org_id: string
          project_id: string
          renewal_solicit_on?: string | null
          sensitivity?: number
          source_confidence?: number | null
          void_conditions?: string | null
          warranty_from?: string | null
          warranty_to?: string | null
        }
        Update: {
          anchor?: Json
          created_at?: string
          document_id?: string
          exclusions?: string | null
          fix_within_days?: number | null
          id?: never
          inspection_dates?: string[]
          onsite_chargeable?: boolean | null
          org_id?: string
          project_id?: string
          renewal_solicit_on?: string | null
          sensitivity?: number
          source_confidence?: number | null
          void_conditions?: string | null
          warranty_from?: string | null
          warranty_to?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "sla_terms_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sla_terms_org_id_project_id_fkey"
            columns: ["org_id", "project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["org_id", "id"]
          },
        ]
      }
      spend_authorizations: {
        Row: {
          authorized_by: string
          consumed_at: string | null
          consumed_ledger_id: number | null
          created_at: string
          estimated_usd: number
          expires_at: string
          id: string
          idempotency_key: string
          kind: string
          org_id: string
          project_id: string | null
        }
        Insert: {
          authorized_by: string
          consumed_at?: string | null
          consumed_ledger_id?: number | null
          created_at?: string
          estimated_usd: number
          expires_at?: string
          id?: string
          idempotency_key: string
          kind: string
          org_id: string
          project_id?: string | null
        }
        Update: {
          authorized_by?: string
          consumed_at?: string | null
          consumed_ledger_id?: number | null
          created_at?: string
          estimated_usd?: number
          expires_at?: string
          id?: string
          idempotency_key?: string
          kind?: string
          org_id?: string
          project_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "spend_authorizations_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "spend_authorizations_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      spend_caps: {
        Row: {
          cap_usd: number
          kind: string
          note: string | null
          org_id: string
          project_id: string | null
          updated_at: string
          updated_by: string | null
        }
        Insert: {
          cap_usd: number
          kind: string
          note?: string | null
          org_id: string
          project_id?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          cap_usd?: number
          kind?: string
          note?: string | null
          org_id?: string
          project_id?: string | null
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "spend_caps_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "spend_caps_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
        ]
      }
      telegram_links: {
        Row: {
          connection_id: string
          created_at: string
          id: string
          last_seen_at: string | null
          org_id: string
          telegram_user_id: string
          user_id: string
          username: string | null
        }
        Insert: {
          connection_id: string
          created_at?: string
          id?: string
          last_seen_at?: string | null
          org_id: string
          telegram_user_id: string
          user_id: string
          username?: string | null
        }
        Update: {
          connection_id?: string
          created_at?: string
          id?: string
          last_seen_at?: string | null
          org_id?: string
          telegram_user_id?: string
          user_id?: string
          username?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "telegram_links_connection_id_fkey"
            columns: ["connection_id"]
            isOneToOne: false
            referencedRelation: "mcp_connections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "telegram_links_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
        ]
      }
      test_cases: {
        Row: {
          actual: string | null
          anchor: Json
          created_at: string
          document_id: string
          expected: string | null
          family: string | null
          id: number
          org_id: string
          precondition: string | null
          project_id: string
          ref: string | null
          result: string | null
          run_kind: string | null
          run_on: string | null
          sensitivity: number
          source_confidence: number | null
          steps: string | null
          title: string
        }
        Insert: {
          actual?: string | null
          anchor?: Json
          created_at?: string
          document_id: string
          expected?: string | null
          family?: string | null
          id?: never
          org_id: string
          precondition?: string | null
          project_id: string
          ref?: string | null
          result?: string | null
          run_kind?: string | null
          run_on?: string | null
          sensitivity?: number
          source_confidence?: number | null
          steps?: string | null
          title: string
        }
        Update: {
          actual?: string | null
          anchor?: Json
          created_at?: string
          document_id?: string
          expected?: string | null
          family?: string | null
          id?: never
          org_id?: string
          precondition?: string | null
          project_id?: string
          ref?: string | null
          result?: string | null
          run_kind?: string | null
          run_on?: string | null
          sensitivity?: number
          source_confidence?: number | null
          steps?: string | null
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "test_cases_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "test_cases_org_id_project_id_fkey"
            columns: ["org_id", "project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["org_id", "id"]
          },
        ]
      }
      traceability: {
        Row: {
          anchor: Json
          created_at: string
          design_ref: string | null
          document_id: string
          id: number
          module: string | null
          org_id: string
          project_id: string
          ref: string | null
          requirement: string
          result: string | null
          sensitivity: number
          source_confidence: number | null
          test_ref: string | null
          tor_clauses: string[]
        }
        Insert: {
          anchor?: Json
          created_at?: string
          design_ref?: string | null
          document_id: string
          id?: never
          module?: string | null
          org_id: string
          project_id: string
          ref?: string | null
          requirement: string
          result?: string | null
          sensitivity?: number
          source_confidence?: number | null
          test_ref?: string | null
          tor_clauses?: string[]
        }
        Update: {
          anchor?: Json
          created_at?: string
          design_ref?: string | null
          document_id?: string
          id?: never
          module?: string | null
          org_id?: string
          project_id?: string
          ref?: string | null
          requirement?: string
          result?: string | null
          sensitivity?: number
          source_confidence?: number | null
          test_ref?: string | null
          tor_clauses?: string[]
        }
        Relationships: [
          {
            foreignKeyName: "traceability_document_id_fkey"
            columns: ["document_id"]
            isOneToOne: false
            referencedRelation: "documents"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "traceability_org_id_project_id_fkey"
            columns: ["org_id", "project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["org_id", "id"]
          },
        ]
      }
      usage_ledger: {
        Row: {
          authorization_id: string | null
          created_at: string
          document_id: string | null
          function_id: number | null
          id: number
          idempotency_key: string
          kind: string
          model: string | null
          org_id: string
          project_id: string | null
          run_id: string | null
          units: number
          usd: number
          vendor: string
        }
        Insert: {
          authorization_id?: string | null
          created_at?: string
          document_id?: string | null
          function_id?: number | null
          id?: never
          idempotency_key: string
          kind: string
          model?: string | null
          org_id: string
          project_id?: string | null
          run_id?: string | null
          units: number
          usd: number
          vendor: string
        }
        Update: {
          authorization_id?: string | null
          created_at?: string
          document_id?: string | null
          function_id?: number | null
          id?: never
          idempotency_key?: string
          kind?: string
          model?: string | null
          org_id?: string
          project_id?: string | null
          run_id?: string | null
          units?: number
          usd?: number
          vendor?: string
        }
        Relationships: [
          {
            foreignKeyName: "usage_ledger_authorization_id_fkey"
            columns: ["authorization_id"]
            isOneToOne: false
            referencedRelation: "spend_authorizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "usage_ledger_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
        ]
      }
      user_preferences: {
        Row: {
          guidance: string
          updated_at: string
          user_id: string
        }
        Insert: {
          guidance?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          guidance?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      workflow_artifacts: {
        Row: {
          byte_size: number
          created_at: string
          created_by: string | null
          filename: string
          id: string
          media_type: string
          org_id: string
          r2_key: string
          run_id: string
          sha256: string
          stage: number
          validated_ok: boolean | null
          validation: Json
        }
        Insert: {
          byte_size: number
          created_at?: string
          created_by?: string | null
          filename: string
          id?: string
          media_type: string
          org_id: string
          r2_key: string
          run_id: string
          sha256: string
          stage: number
          validated_ok?: boolean | null
          validation?: Json
        }
        Update: {
          byte_size?: number
          created_at?: string
          created_by?: string | null
          filename?: string
          id?: string
          media_type?: string
          org_id?: string
          r2_key?: string
          run_id?: string
          sha256?: string
          stage?: number
          validated_ok?: boolean | null
          validation?: Json
        }
        Relationships: [
          {
            foreignKeyName: "workflow_artifacts_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workflow_artifacts_org_id_run_id_fkey"
            columns: ["org_id", "run_id"]
            isOneToOne: false
            referencedRelation: "runs"
            referencedColumns: ["org_id", "id"]
          },
          {
            foreignKeyName: "workflow_artifacts_run_id_fkey"
            columns: ["run_id"]
            isOneToOne: false
            referencedRelation: "runs"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      project_coverage: {
        Row: {
          commercial_critical: boolean | null
          doc_type: string | null
          embedded: number | null
          failed: number | null
          fragments: number | null
          not_ready: string[] | null
          org_id: string | null
          project_id: string | null
          total: number | null
        }
        Relationships: [
          {
            foreignKeyName: "documents_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "orgs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "documents_org_id_project_id_fkey"
            columns: ["org_id", "project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["org_id", "id"]
          },
        ]
      }
    }
    Functions: {
      active_third_party_providers: {
        Args: { p_org_id: string }
        Returns: {
          acknowledged_at: string
          acknowledged_by: string
          component_id: string
          model_id: string
          notice_version: string
          provider: string
        }[]
      }
      agent_client: { Args: never; Returns: string }
      agent_org: { Args: never; Returns: string }
      agent_project: { Args: never; Returns: string }
      agent_run: { Args: never; Returns: string }
      agent_search_chunks: {
        Args: {
          p_embedding?: string
          p_limit?: number
          p_query_seg: string
          p_run_id: string
        }
        Returns: {
          anchor: Json
          anchor_kind: string
          chunk_id: number
          citable: boolean
          doc_type: string
          document_id: string
          filename: string
          page_index: number
          project_id: string
          quality_flag: string
          score: number
          text: string
        }[]
      }
      ai_settings_for_org: {
        Args: { p_org_id: string }
        Returns: {
          component_id: string
          model_id: string
          note: string
          updated_at: string
        }[]
      }
      append_caption_chunks: {
        Args: { p_captions: Json; p_document_id: string }
        Returns: number
      }
      apply_classification: {
        Args: {
          p_blank_template?: boolean
          p_doc_type: string
          p_document_id: string
          p_fragment_note?: string
          p_is_fragment?: boolean
          p_signals?: string[]
        }
        Returns: string
      }
      ask_required_rank: {
        Args: { p_reason: string; p_risk_keys: string[] }
        Returns: number
      }
      bootstrap_org: {
        Args: { org_name: string; org_slug: string }
        Returns: string
      }
      can_manage_permissions: { Args: { check_org: string }; Returns: boolean }
      can_manage_spend: { Args: { check_org: string }; Returns: boolean }
      chain_outbox_claim: {
        Args: { p_limit?: number }
        Returns: {
          out_attempts: number
          out_id: number
          out_org_id: string
          out_reason: string
          out_run_id: string
        }[]
      }
      chain_outbox_mark_error: {
        Args: { p_error: string; p_id: number }
        Returns: boolean
      }
      chain_outbox_mark_sent: { Args: { p_id: number }; Returns: boolean }
      check_coverage: {
        Args: { p_project_id: string }
        Returns: {
          critical_embedded: number
          critical_total: number
          docs_embedded: number
          docs_total: number
          fragments: string[]
          missing_files: string[]
          ready: boolean
          reason: string
        }[]
      }
      chunks_awaiting_embedding: {
        Args: { p_document_id: string }
        Returns: {
          ordinal: number
          text_for_embedding: string
        }[]
      }
      claim_next_document: { Args: { p_project_id?: string }; Returns: string }
      correction_summary: {
        Args: { p_project_id?: string }
        Returns: {
          by_client: number
          by_vendor: number
          cause_unknown: number
          closed_items: number
          documents: number
          median_days_open: number
          open_items: number
          total: number
        }[]
      }
      coverage_gate: {
        Args: { p_needs_commercial?: boolean; p_project_id: string }
        Returns: {
          absent_doc_types: string[]
          allowed: boolean
          critical_embedded: number
          critical_total: number
          docs_embedded: number
          docs_total: number
          fragments: string[]
          message: string
          missing_files: string[]
          reason: string
        }[]
      }
      create_manual_document: {
        Args: {
          p_body: string
          p_body_seg: string
          p_char_length: number
          p_project_id: string
          p_tags?: string[]
          p_title: string
        }
        Returns: string
      }
      defect_summary: {
        Args: { p_project_id?: string }
        Returns: {
          distinct_refs: number
          distinct_test_cases: number
          documents: number
          linked_to_test_case: number
          open_items: number
          total: number
        }[]
      }
      document_chunk_counts: {
        Args: { p_project_id: string }
        Returns: {
          chunks: number
          citable_chunks: number
          document_id: string
        }[]
      }
      extraction_backlog: {
        Args: { p_project_id?: string }
        Returns: {
          chunked: number
          embedded: number
          extracting: number
          failed: number
          pending: number
        }[]
      }
      factory_is_open: { Args: { check_org: string }; Returns: boolean }
      fail_document_extraction: {
        Args: { p_document_id: string; p_error: string }
        Returns: undefined
      }
      failed_test_cases: {
        Args: { p_project_id?: string }
        Returns: {
          documents: number
          last_run_on: string
          ref: string
          runs: number
          title: string
        }[]
      }
      find_extraction_artifact: {
        Args: {
          p_extractor_version: string
          p_org_id: string
          p_sha256: string
        }
        Returns: {
          bytes: number
          created_at: string
          page_count: number
          r2_key: string
        }[]
      }
      find_precedent: {
        Args: {
          p_client_id: string
          p_decision_point: string
          p_project_id: string
          p_risk_key?: string
        }
        Returns: {
          display_no: number
          id: string
          outcome: string
          question: string
          rationale: string
          resolved_at: string
          same_project: boolean
        }[]
      }
      is_agent: { Args: never; Returns: boolean }
      is_org_member: { Args: { check_org: string }; Returns: boolean }
      is_platform_admin: { Args: never; Returns: boolean }
      is_runner: { Args: never; Returns: boolean }
      is_stable_idempotency_key: { Args: { k: string }; Returns: boolean }
      karant_agent_begin: { Args: { p_run_id: string }; Returns: Json }
      karant_can: { Args: { cap: string; check_org: string }; Returns: boolean }
      karant_captioning_lease: { Args: never; Returns: string }
      karant_chain_outbox_lease: { Args: never; Returns: string }
      karant_chain_outbox_max_attempts: { Args: never; Returns: number }
      karant_claim_email_test: {
        Args: { p_key: string; p_org: string }
        Returns: {
          day_limit: number
          status: string
          used: number
        }[]
      }
      karant_claims: { Args: never; Returns: Json }
      karant_clearance: { Args: { check_org: string }; Returns: number }
      karant_clearance_of: {
        Args: { check_org: string; who: string }
        Returns: number
      }
      karant_commercial_doc_types: { Args: never; Returns: string[] }
      karant_extraction_lease: { Args: never; Returns: string }
      karant_is_org_owner_or_admin: {
        Args: { check_org: string }
        Returns: boolean
      }
      karant_lock_down_routines: { Args: never; Returns: number }
      karant_max_attempts: { Args: never; Returns: number }
      karant_raise_loop_ask: {
        Args: { p_run_id: string }
        Returns: {
          already_open: boolean
          ask_id: string
        }[]
      }
      karant_recompute_role_rank: {
        Args: { p_org: string; p_role: string }
        Returns: undefined
      }
      karant_runner_id: { Args: never; Returns: string }
      karant_search: {
        Args: {
          p_candidates?: number
          p_embedding?: string
          p_limit?: number
          p_per_doc_cap?: number
          p_project_ids: string[]
          p_query_seg: string
        }
        Returns: {
          anchor: Json
          anchor_kind: string
          chunk_id: number
          citable: boolean
          doc_type: string
          document_id: string
          filename: string
          page_index: number
          project_id: string
          quality_flag: string
          score: number
          text: string
        }[]
      }
      karant_seed_default_roles: { Args: { p_org: string }; Returns: undefined }
      karant_whoami: {
        Args: never
        Returns: {
          can_answer_asks: boolean
          can_approve_risky: boolean
          can_manage_people: boolean
          can_see_commercial: boolean
          can_see_costs: boolean
          clearance: number
          org_id: string
          org_name: string
          role: string
          user_id: string
          visible_projects: number
        }[]
      }
      karant_workflow_rows: { Args: never; Returns: string[] }
      mcp_heartbeat: {
        Args: { p_connection_id: string; p_refresh_token: string }
        Returns: {
          reason: string
          revoked: boolean
        }[]
      }
      mcp_revoke: {
        Args: { p_connection_id: string }
        Returns: {
          refresh_token: string
        }[]
      }
      my_org_list: {
        Args: never
        Returns: {
          created_at: string
          name: string
          org_id: string
          role: string
          slug: string
        }[]
      }
      org_add_member_by_email: {
        Args: { p_email: string; p_org_id: string; p_role: string }
        Returns: {
          status: string
        }[]
      }
      org_decide_join: {
        Args: { p_approve: boolean; p_request_id: string; p_role?: string }
        Returns: {
          status: string
        }[]
      }
      org_invite_accept: {
        Args: { p_token_hash: string }
        Returns: {
          org_slug: string
          status: string
        }[]
      }
      org_invite_create: {
        Args: {
          p_days?: number
          p_email: string
          p_note?: string
          p_org: string
          p_role: string
          p_token_hash: string
        }
        Returns: {
          invite_id: string
          status: string
        }[]
      }
      org_invite_peek: {
        Args: { p_token_hash: string }
        Returns: {
          expires_at: string
          org_name: string
          org_slug: string
          role: string
          role_label: string
          status: string
        }[]
      }
      org_invite_revoke: {
        Args: { p_id: string }
        Returns: {
          status: string
        }[]
      }
      org_leave: { Args: { p_org_id: string }; Returns: string }
      org_member_list: {
        Args: never
        Returns: {
          email: string
          is_self: boolean
          joined_at: string
          project_count: number
          rank: number
          role: string
          user_id: string
        }[]
      }
      org_member_projects: {
        Args: { p_user_id: string }
        Returns: {
          assigned: boolean
          project_id: string
          project_name: string
        }[]
      }
      org_my_join_request: {
        Args: never
        Returns: {
          created_at: string
          id: string
          requested_slug: string
        }[]
      }
      org_my_join_requests: {
        Args: never
        Returns: {
          created_at: string
          id: string
          requested_role: string
          requested_slug: string
        }[]
      }
      org_pending_join_requests: {
        Args: { p_org_id: string }
        Returns: {
          created_at: string
          email: string
          id: string
          note: string
          requested_role: string
          user_id: string
        }[]
      }
      org_public_directory: {
        Args: never
        Returns: {
          id: string
          name: string
          slug: string
        }[]
      }
      org_remove_member: {
        Args: { p_org: string; p_user: string }
        Returns: {
          status: string
        }[]
      }
      org_request_join: {
        Args: { p_note?: string; p_role?: string; p_slug: string }
        Returns: {
          status: string
        }[]
      }
      org_set_visibility: {
        Args: { p_org_id: string; p_visibility: string }
        Returns: string
      }
      platform_org_list: {
        Args: never
        Returns: {
          created_at: string
          members: number
          name: string
          org_id: string
          slug: string
        }[]
      }
      provider_needs_acknowledgement: {
        Args: { p_provider: string }
        Returns: boolean
      }
      reap_orphaned_chains: {
        Args: { p_idle?: string; p_limit?: number }
        Returns: number
      }
      reap_stale_chain_outbox: { Args: { p_limit?: number }; Returns: number }
      reap_stale_claims: { Args: never; Returns: number }
      reap_stale_runner_jobs: { Args: never; Returns: number }
      record_document_findings: {
        Args: { p_document_id: string; p_findings: Json }
        Returns: number
      }
      record_extraction_artifact: {
        Args: {
          p_bytes?: number
          p_extractor_version: string
          p_org_id: string
          p_page_count?: number
          p_r2_key: string
          p_sha256: string
        }
        Returns: boolean
      }
      record_usage: {
        Args: {
          p_authorization_id?: string
          p_document_id?: string
          p_function_id?: number
          p_idempotency_key: string
          p_kind: string
          p_model?: string
          p_org_id: string
          p_project_id?: string
          p_run_id?: string
          p_units: number
          p_usd: number
          p_vendor: string
        }
        Returns: {
          charged: boolean
          ledger_id: number
        }[]
      }
      register_versus_reality: {
        Args: { p_project_id?: string }
        Returns: {
          blockers: number
          cause_unknown: number
          corrections_by_client: number
          corrections_logged: number
          risks_logged: number
          risks_materialised: number
        }[]
      }
      risk_summary: {
        Args: { p_project_id?: string }
        Returns: {
          documents: number
          high_exposure: number
          materialised: number
          scored: number
          total: number
          with_mitigation: number
          with_owner: number
        }[]
      }
      role_rank: { Args: { r: string }; Returns: number }
      runner_claim_job: {
        Args: { p_runner_id: string }
        Returns: {
          job_id: string
          org_id: string
          run_id: string
          source_key: string
        }[]
      }
      runner_job_log: { Args: { p_job_id: string }; Returns: string }
      runner_job_source: { Args: { p_job_id: string }; Returns: string }
      runner_post_result: {
        Args: {
          p_job_id: string
          p_log_key?: string
          p_results?: Json
          p_state: string
          p_summary?: Json
        }
        Returns: number
      }
      runner_sandbox_acknowledged: {
        Args: { check_org: string; p_version?: string }
        Returns: boolean
      }
      search_chunks: {
        Args: {
          p_candidates?: number
          p_embedding?: string
          p_limit?: number
          p_per_doc_cap?: number
          p_project_ids: string[]
          p_query_seg: string
        }
        Returns: {
          anchor: Json
          anchor_kind: string
          chunk_id: number
          citable: boolean
          doc_type: string
          document_id: string
          filename: string
          page_index: number
          project_id: string
          quality_flag: string
          score: number
          text: string
        }[]
      }
      sensitivity_for_doc_type: { Args: { dt: string }; Returns: number }
      set_ai_model_acknowledged: {
        Args: {
          p_component_id: string
          p_model_id: string
          p_note?: string
          p_notice_version?: string
          p_org_id: string
          p_provider: string
        }
        Returns: undefined
      }
      set_rework_laps: {
        Args: { p_laps: number; p_org_id: string }
        Returns: number
      }
      set_spend_cap: {
        Args: {
          p_cap_usd: number
          p_kind: string
          p_note?: string
          p_org_id: string
          p_project_id?: string
        }
        Returns: undefined
      }
      show_limit: { Args: never; Returns: number }
      show_trgm: { Args: { "": string }; Returns: string[] }
      spend_authorize: {
        Args: {
          p_estimated_usd: number
          p_idempotency_key: string
          p_kind: string
          p_org_id: string
          p_project_id?: string
        }
        Returns: {
          allowed: boolean
          authorization_id: string
          cap_usd: number
          estimated: number
          headroom: number
          reason: string
          reserved_usd: number
          spent_usd: number
        }[]
      }
      spend_gate: {
        Args: {
          p_estimated_usd: number
          p_kind: string
          p_org_id: string
          p_project_id?: string
        }
        Returns: {
          allowed: boolean
          cap_usd: number
          estimated: number
          headroom: number
          reason: string
          spent_usd: number
        }[]
      }
      spend_to_date: {
        Args: { p_kind: string; p_org_id: string; p_project_id?: string }
        Returns: number
      }
      test_case_summary: {
        Args: { p_project_id?: string }
        Returns: {
          blocked: number
          distinct_failed: number
          distinct_passed: number
          distinct_refs: number
          documents: number
          not_run: number
          total_cases: number
          total_failed: number
          total_passed: number
          unknown_result: number
          unreferenced: number
        }[]
      }
      visible_project_ids:
        | { Args: never; Returns: string[] }
        | { Args: { check_org: string }; Returns: string[] }
      write_chunk_embeddings: {
        Args: { p_document_id: string; p_embeddings: Json; p_model?: string }
        Returns: number
      }
      write_corrections: {
        Args: { p_document_id: string; p_rows: Json }
        Returns: number
      }
      write_defects: {
        Args: { p_document_id: string; p_rows: Json }
        Returns: number
      }
      write_document_chunks: {
        Args: {
          p_chunks: Json
          p_document_id: string
          p_extractor: string
          p_extractor_version: string
          p_has_text_layer?: boolean
          p_page_count?: number
          p_status?: string
          p_thai_glyph_corrupt?: boolean
        }
        Returns: number
      }
      write_risks: {
        Args: { p_document_id: string; p_rows: Json }
        Returns: number
      }
      write_test_cases: {
        Args: { p_document_id: string; p_rows: Json }
        Returns: number
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
