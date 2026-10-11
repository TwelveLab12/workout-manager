// Types de la base, écrits à la main d'après `supabase/migrations/` (séances, bibliothèque), dans
// la forme que produit `supabase gen types typescript`. Une fois le projet lié à la CLI, les
// régénérer (voir docs/supabase.md) remplace ce fichier sans rien changer d'autre.

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Tables: {
      workouts: {
        Row: {
          user_id: string;
          id: string;
          date: string;
          data: Json;
          created_at: string;
          updated_at: string;
          deleted_at: string | null;
          synced_at: string;
        };
        Insert: {
          user_id?: string;
          id: string;
          date: string;
          data: Json;
          created_at: string;
          updated_at: string;
          deleted_at?: string | null;
          synced_at?: string;
        };
        Update: {
          user_id?: string;
          id?: string;
          date?: string;
          data?: Json;
          created_at?: string;
          updated_at?: string;
          deleted_at?: string | null;
          synced_at?: string;
        };
        Relationships: [];
      };
      library_items: {
        Row: {
          user_id: string;
          id: string;
          kind: string;
          data: Json;
          created_at: string;
          updated_at: string;
          deleted_at: string | null;
          synced_at: string;
        };
        Insert: {
          user_id?: string;
          id: string;
          kind: string;
          data: Json;
          created_at: string;
          updated_at: string;
          deleted_at?: string | null;
          synced_at?: string;
        };
        Update: {
          user_id?: string;
          id?: string;
          kind?: string;
          data?: Json;
          created_at?: string;
          updated_at?: string;
          deleted_at?: string | null;
          synced_at?: string;
        };
        Relationships: [];
      };
    };
    Views: { [_ in never]: never };
    Functions: {
      delete_my_account: { Args: Record<PropertyKey, never>; Returns: undefined };
    };
    Enums: { [_ in never]: never };
    CompositeTypes: { [_ in never]: never };
  };
};
