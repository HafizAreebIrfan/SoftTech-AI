import { BoxIcon } from "../../../../../assets/icons";
import indicators from "../../../../../styles/adminIndicators.module.css";
import viewStyles from "../../../../../styles/ApiTrackerTab.presentation.module.css";
import React from "react";
import styles from "../../../../../styles/adminpreview.module.css";
import { useThemeStore } from "../../../../../hooks/usetheme";
import { ApiItem } from "../types";

interface ApiTrackerTabProps {
  apiSearchQuery: string;
  setApiSearchQuery: (q: string) => void;
  isAddApiOpen: boolean;
  setIsAddApiOpen: (open: boolean) => void;
  newApiName: string;
  setNewApiName: (name: string) => void;
  newApiMethod: "GET" | "POST" | "PUT" | "DELETE";
  setNewApiMethod: (method: "GET" | "POST" | "PUT" | "DELETE") => void;
  newApiUrl: string;
  setNewApiUrl: (url: string) => void;
  newApiEndpoint: string;
  setNewApiEndpoint: (path: string) => void;
  newApiAuth: string;
  setNewApiAuth: (auth: string) => void;
  handleAddApi: (e: React.FormEvent) => void;
  deleteApi: (id: string) => void;
  filteredApis: ApiItem[];
}

const ApiTrackerTab: React.FC<ApiTrackerTabProps> = ({
  apiSearchQuery,
  setApiSearchQuery,
  isAddApiOpen,
  setIsAddApiOpen,
  newApiName,
  setNewApiName,
  newApiMethod,
  setNewApiMethod,
  newApiUrl,
  setNewApiUrl,
  newApiEndpoint,
  setNewApiEndpoint,
  newApiAuth,
  setNewApiAuth,
  handleAddApi,
  deleteApi,
  filteredApis
}) => {
  const { colors, isDark } = useThemeStore();


  return (
    <>
      <div className={styles.sectionCard}>
        <div className={styles.cardHeader}>
          <h2 className={styles.cardTitle}><BoxIcon size={18} /> Registered API Integrations</h2>
          <button
            className={[styles.btnPrimary, viewStyles.button1].filter(Boolean).join(" ")}

            onClick={() => setIsAddApiOpen(true)}
          >
            + Add API Endpoint
          </button>
        </div>

        {/* Filter Search */}
        <div className={styles.formGroup}>
          <input
            type="text"
            className={[styles.formInput, viewStyles.text4, (isDark ? viewStyles.surface2 : viewStyles.surface3)].filter(Boolean).join(" ")}

            placeholder="Search API Name, Base URL, or Endpoint..."
            value={apiSearchQuery}
            onChange={(e) => setApiSearchQuery(e.target.value)}
          />
        </div>

        {/* API list Table */}
        <div className={styles.tableContainer}>
          {filteredApis.length === 0 ? (
            <div className={viewStyles.text5} >
              No API endpoints matched your query.
            </div>
          ) : (
            <table className={styles.customTable}>
              <thead>
                <tr>
                  <th className={viewStyles.text6} >API Service</th>
                  <th className={viewStyles.text7} >Method</th>
                  <th className={viewStyles.text8} >Target URL</th>
                  <th className={viewStyles.text9} >Authentication</th>
                  <th className={viewStyles.text10} >Status</th>
                  <th className={viewStyles.text11} >Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredApis.map(api => (
                  <tr key={api.id} className={viewStyles.element12} >
                    <td className={viewStyles.text13} >{api.name}</td>
                    <td>
                      <span className={`${styles.badge} ${indicators.methodBadge}`} data-method={api.method}>
                        {api.method}
                      </span>
                    </td>
                    <td className={viewStyles.element14} >
                      <span className={viewStyles.text15} >{api.baseUrl}</span>
                      <span className={viewStyles.text16} >{api.endpoint}</span>
                    </td>
                    <td className={viewStyles.text17} >{api.authtype}</td>
                    <td>
                      <span className={viewStyles.layout18} >
                        <span
                          className={[styles.statusDot, (api.status === "Active" ? viewStyles.surface19 : viewStyles.surface20)].filter(Boolean).join(" ")}
                        />
                        {api.status}
                      </span>
                    </td>
                    <td>
                      <button
                        className={[styles.btnSecondary, viewStyles.button21].filter(Boolean).join(" ")}

                        onClick={() => deleteApi(api.id)}
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* API ADDING MODAL */}
      {isAddApiOpen && (
        <div className={styles.modalOverlay}>
          <form
            className={[styles.modalContent, viewStyles.surface22].filter(Boolean).join(" ")}

            onSubmit={handleAddApi}
          >
            <h3
              className={viewStyles.heading23}
            >
              Register New API Endpoint
            </h3>

            <div className={styles.formGroup}>
              <label className={[styles.formLabel, viewStyles.text24].filter(Boolean).join(" ")} >API Integration Name</label>
              <input
                type="text"
                className={[styles.formInput, viewStyles.text27, (isDark ? viewStyles.surface25 : viewStyles.surface26)].filter(Boolean).join(" ")}

                placeholder="e.g. Sales Inventory Database"
                value={newApiName}
                onChange={(e) => setNewApiName(e.target.value)}
                required
              />
            </div>

            <div className={styles.formRow}>
              <div className={styles.formGroup}>
                <label className={[styles.formLabel, viewStyles.text28].filter(Boolean).join(" ")} >HTTP Request Method</label>
                <select
                  className={[styles.formSelect, viewStyles.text31, (isDark ? viewStyles.surface29 : viewStyles.surface30)].filter(Boolean).join(" ")}

                  value={newApiMethod}
                  onChange={(e) => setNewApiMethod(e.target.value as any)}
                >
                  <option value="GET">GET</option>
                  <option value="POST">POST</option>
                  <option value="PUT">PUT</option>
                  <option value="DELETE">DELETE</option>
                </select>
              </div>

              <div className={styles.formGroup}>
                <label className={[styles.formLabel, viewStyles.text32].filter(Boolean).join(" ")} >Authentication Type</label>
                <select
                  className={[styles.formSelect, viewStyles.text35, (isDark ? viewStyles.surface33 : viewStyles.surface34)].filter(Boolean).join(" ")}

                  value={newApiAuth}
                  onChange={(e) => setNewApiAuth(e.target.value)}
                >
                  <option value="None">None (Public)</option>
                  <option value="API Key">API Key Header</option>
                  <option value="Bearer Token">Bearer JWT Token</option>
                  <option value="OAuth2">OAuth 2.0 Credentials</option>
                </select>
              </div>
            </div>

            <div className={styles.formGroup}>
              <label className={[styles.formLabel, viewStyles.text36].filter(Boolean).join(" ")} >Base Host URL</label>
              <input
                type="url"
                className={[styles.formInput, viewStyles.text39, (isDark ? viewStyles.surface37 : viewStyles.surface38)].filter(Boolean).join(" ")}

                placeholder="e.g. https://api.mycompany.com"
                value={newApiUrl}
                onChange={(e) => setNewApiUrl(e.target.value)}
                required
              />
            </div>

            <div className={styles.formGroup}>
              <label className={[styles.formLabel, viewStyles.text40].filter(Boolean).join(" ")} >Endpoint Path</label>
              <input
                type="text"
                className={[styles.formInput, viewStyles.text43, (isDark ? viewStyles.surface41 : viewStyles.surface42)].filter(Boolean).join(" ")}

                placeholder="e.g. /v2/inventory/items"
                value={newApiEndpoint}
                onChange={(e) => setNewApiEndpoint(e.target.value)}
                required
              />
            </div>

            <div className={viewStyles.layout44} >
              <button
                type="button"
                className={[styles.btnSecondary, viewStyles.button45].filter(Boolean).join(" ")}

                onClick={() => setIsAddApiOpen(false)}
              >
                Cancel
              </button>
              <button
                type="submit"
                className={[styles.btnPrimary, viewStyles.button46].filter(Boolean).join(" ")}

              >
                Register API
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
};

export default ApiTrackerTab;
