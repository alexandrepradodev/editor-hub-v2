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
    PostgrestVersion: "14.1"
  }
  public: {
    Tables: {
      ad_entries: {
        Row: {
          calendar_task_id: string | null
          copy: string | null
          created_at: string
          data: string
          data_fim: string | null
          editor_id: string
          id: string
          leva: string
          material: string
          nota: number | null
          observacoes: string | null
          period_id: string
          plataforma: string
          projeto: string
          quantidade: number
          sem_task: boolean
          task_code: string | null
          valor: number
        }
        Insert: {
          calendar_task_id?: string | null
          copy?: string | null
          created_at?: string
          data?: string
          data_fim?: string | null
          editor_id: string
          id?: string
          leva?: string
          material?: string
          nota?: number | null
          observacoes?: string | null
          period_id: string
          plataforma?: string
          projeto: string
          quantidade?: number
          sem_task?: boolean
          task_code?: string | null
          valor?: number
        }
        Update: {
          calendar_task_id?: string | null
          copy?: string | null
          created_at?: string
          data?: string
          data_fim?: string | null
          editor_id?: string
          id?: string
          leva?: string
          material?: string
          nota?: number | null
          observacoes?: string | null
          period_id?: string
          plataforma?: string
          projeto?: string
          quantidade?: number
          sem_task?: boolean
          task_code?: string | null
          valor?: number
        }
        Relationships: [
          {
            foreignKeyName: "ad_entries_editor_id_fkey"
            columns: ["editor_id"]
            isOneToOne: false
            referencedRelation: "editors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ad_entries_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "periods"
            referencedColumns: ["id"]
          },
        ]
      }
      calendar_tasks: {
        Row: {
          ad_entry_ids: string[] | null
          avaliado: boolean | null
          copy: string | null
          created_at: string | null
          data_fim: string
          data_inicio: string
          editor_ids: string[]
          id: string
          nome: string
          nota: number | null
          observacoes: string | null
          period_id: string
          plataforma: string | null
          projeto: string | null
          quantidade: number | null
          sub_material: string | null
          task_code: string | null
          tipo: string
          updated_at: string | null
          valor: number | null
          vsl_entry_ids: string[] | null
        }
        Insert: {
          ad_entry_ids?: string[] | null
          avaliado?: boolean | null
          copy?: string | null
          created_at?: string | null
          data_fim: string
          data_inicio: string
          editor_ids?: string[]
          id?: string
          nome: string
          nota?: number | null
          observacoes?: string | null
          period_id: string
          plataforma?: string | null
          projeto?: string | null
          quantidade?: number | null
          sub_material?: string | null
          task_code?: string | null
          tipo: string
          updated_at?: string | null
          valor?: number | null
          vsl_entry_ids?: string[] | null
        }
        Update: {
          ad_entry_ids?: string[] | null
          avaliado?: boolean | null
          copy?: string | null
          created_at?: string | null
          data_fim?: string
          data_inicio?: string
          editor_ids?: string[]
          id?: string
          nome?: string
          nota?: number | null
          observacoes?: string | null
          period_id?: string
          plataforma?: string | null
          projeto?: string | null
          quantidade?: number | null
          sub_material?: string | null
          task_code?: string | null
          tipo?: string
          updated_at?: string | null
          valor?: number | null
          vsl_entry_ids?: string[] | null
        }
        Relationships: []
      }
      editors: {
        Row: {
          cargo: string
          created_at: string
          id: string
          nome: string
          salario_fixo: number
          status: string
          tipo: string
          user_id: string | null
        }
        Insert: {
          cargo: string
          created_at?: string
          id?: string
          nome: string
          salario_fixo?: number
          status?: string
          tipo?: string
          user_id?: string | null
        }
        Update: {
          cargo?: string
          created_at?: string
          id?: string
          nome?: string
          salario_fixo?: number
          status?: string
          tipo?: string
          user_id?: string | null
        }
        Relationships: []
      }
      manual_adjustments: {
        Row: {
          created_at: string
          editor_id: string
          id: string
          justificativa: string
          period_id: string
          valor_ajustado: number
          valor_original: number
        }
        Insert: {
          created_at?: string
          editor_id: string
          id?: string
          justificativa: string
          period_id: string
          valor_ajustado?: number
          valor_original?: number
        }
        Update: {
          created_at?: string
          editor_id?: string
          id?: string
          justificativa?: string
          period_id?: string
          valor_ajustado?: number
          valor_original?: number
        }
        Relationships: [
          {
            foreignKeyName: "manual_adjustments_editor_id_fkey"
            columns: ["editor_id"]
            isOneToOne: false
            referencedRelation: "editors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "manual_adjustments_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "periods"
            referencedColumns: ["id"]
          },
        ]
      }
      monthly_closings: {
        Row: {
          created_at: string
          editor_id: string
          id: string
          period_id: string
          status: string
          total_ads: number
          total_ajuste: number
          total_final: number
          total_lead: number
          total_ml: number
          total_qualidade_levas: number
          total_salario: number
          total_validacoes: number
          total_vsl: number
        }
        Insert: {
          created_at?: string
          editor_id: string
          id?: string
          period_id: string
          status?: string
          total_ads?: number
          total_ajuste?: number
          total_final?: number
          total_lead?: number
          total_ml?: number
          total_qualidade_levas?: number
          total_salario?: number
          total_validacoes?: number
          total_vsl?: number
        }
        Update: {
          created_at?: string
          editor_id?: string
          id?: string
          period_id?: string
          status?: string
          total_ads?: number
          total_ajuste?: number
          total_final?: number
          total_lead?: number
          total_ml?: number
          total_qualidade_levas?: number
          total_salario?: number
          total_validacoes?: number
          total_vsl?: number
        }
        Relationships: [
          {
            foreignKeyName: "monthly_closings_editor_id_fkey"
            columns: ["editor_id"]
            isOneToOne: false
            referencedRelation: "editors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "monthly_closings_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "periods"
            referencedColumns: ["id"]
          },
        ]
      }
      periods: {
        Row: {
          ano: number
          created_at: string
          id: string
          mes: number
          prazo: number
          status: string
        }
        Insert: {
          ano: number
          created_at?: string
          id?: string
          mes: number
          prazo?: number
          status?: string
        }
        Update: {
          ano?: number
          created_at?: string
          id?: string
          mes?: number
          prazo?: number
          status?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          created_at: string
          email: string | null
          id: string
          nome: string
          user_id: string
        }
        Insert: {
          created_at?: string
          email?: string | null
          id?: string
          nome: string
          user_id: string
        }
        Update: {
          created_at?: string
          email?: string | null
          id?: string
          nome?: string
          user_id?: string
        }
        Relationships: []
      }
      qualidade_levas: {
        Row: {
          created_at: string
          editor_id: string
          id: string
          levas: Json
          percentual: number
          period_id: string
          pontos_maximos: number
          total_pontos: number
          valor_bonus: number
        }
        Insert: {
          created_at?: string
          editor_id: string
          id?: string
          levas?: Json
          percentual?: number
          period_id: string
          pontos_maximos?: number
          total_pontos?: number
          valor_bonus?: number
        }
        Update: {
          created_at?: string
          editor_id?: string
          id?: string
          levas?: Json
          percentual?: number
          period_id?: string
          pontos_maximos?: number
          total_pontos?: number
          valor_bonus?: number
        }
        Relationships: [
          {
            foreignKeyName: "qualidade_levas_editor_id_fkey"
            columns: ["editor_id"]
            isOneToOne: false
            referencedRelation: "editors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "qualidade_levas_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "periods"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      validations: {
        Row: {
          created_at: string
          editor_id: string
          id: string
          investimento: number | null
          material: string
          period_id: string
          quantidade: number
          roas: number | null
          tipo: string
          valor_total: number
        }
        Insert: {
          created_at?: string
          editor_id: string
          id?: string
          investimento?: number | null
          material: string
          period_id: string
          quantidade?: number
          roas?: number | null
          tipo: string
          valor_total?: number
        }
        Update: {
          created_at?: string
          editor_id?: string
          id?: string
          investimento?: number | null
          material?: string
          period_id?: string
          quantidade?: number
          roas?: number | null
          tipo?: string
          valor_total?: number
        }
        Relationships: [
          {
            foreignKeyName: "validations_editor_id_fkey"
            columns: ["editor_id"]
            isOneToOne: false
            referencedRelation: "editors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "validations_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "periods"
            referencedColumns: ["id"]
          },
        ]
      }
      vsl_editor_evaluations: {
        Row: {
          created_at: string
          editor_id: string
          id: string
          kpi_prazo: number
          kpi_qualidade_briefing: number
          kpi_qualidade_comunicacao: number
          kpi_qualidade_material: number
          kpi_qualidade_retrabalho: number
          kpi_qualidade_total: number | null
          kpi_retrabalho: number
          total_pts: number | null
          valor_calculado: number
          vsl_entry_id: string
        }
        Insert: {
          created_at?: string
          editor_id: string
          id?: string
          kpi_prazo?: number
          kpi_qualidade_briefing?: number
          kpi_qualidade_comunicacao?: number
          kpi_qualidade_material?: number
          kpi_qualidade_retrabalho?: number
          kpi_qualidade_total?: number | null
          kpi_retrabalho?: number
          total_pts?: number | null
          valor_calculado?: number
          vsl_entry_id: string
        }
        Update: {
          created_at?: string
          editor_id?: string
          id?: string
          kpi_prazo?: number
          kpi_qualidade_briefing?: number
          kpi_qualidade_comunicacao?: number
          kpi_qualidade_material?: number
          kpi_qualidade_retrabalho?: number
          kpi_qualidade_total?: number | null
          kpi_retrabalho?: number
          total_pts?: number | null
          valor_calculado?: number
          vsl_entry_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "vsl_editor_evaluations_editor_id_fkey"
            columns: ["editor_id"]
            isOneToOne: false
            referencedRelation: "editors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vsl_editor_evaluations_vsl_entry_id_fkey"
            columns: ["vsl_entry_id"]
            isOneToOne: false
            referencedRelation: "vsl_entries"
            referencedColumns: ["id"]
          },
        ]
      }
      vsl_entries: {
        Row: {
          calendar_task_id: string | null
          clickup_task_id: string | null
          copy: string | null
          created_at: string
          data: string
          data_fim: string | null
          editor_ids: string[]
          id: string
          link_frameio: string | null
          observacoes: string | null
          period_id: string
          tipo: string
          titulo: string
        }
        Insert: {
          calendar_task_id?: string | null
          clickup_task_id?: string | null
          copy?: string | null
          created_at?: string
          data?: string
          data_fim?: string | null
          editor_ids?: string[]
          id?: string
          link_frameio?: string | null
          observacoes?: string | null
          period_id: string
          tipo: string
          titulo: string
        }
        Update: {
          calendar_task_id?: string | null
          clickup_task_id?: string | null
          copy?: string | null
          created_at?: string
          data?: string
          data_fim?: string | null
          editor_ids?: string[]
          id?: string
          link_frameio?: string | null
          observacoes?: string | null
          period_id?: string
          tipo?: string
          titulo?: string
        }
        Relationships: [
          {
            foreignKeyName: "vsl_entries_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "periods"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
    }
    Enums: {
      app_role: "head" | "editor"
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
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
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["head", "editor"],
    },
  },
} as const
