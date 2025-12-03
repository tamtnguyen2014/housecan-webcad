export interface IMetaData {
    metaData: {
        id: number;
        created_at: string;
        updated_at: string;
        created_by: number | null;
        updated_by: number | null;
        deleted_at: string | null;
        client_id: number;
        project_room_id: number | null;
        project_drawing2ds_id: number | null;
        type: string;
        category_spec_master_id: number | null;
        element_master_id: number | null;
        specs_id: number | null;
        room_specs_id: number | null;
        object_type: string | null;
        project: number;
        location: number;
        spec_master_id: number | null;
    };
}